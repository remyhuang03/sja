package analyzer

import (
	"encoding/json"
	"fmt"
	"reflect"
	"strings"
	"testing"
)

func compareJSON(t *testing.T, a, b string) Comparison {
	t.Helper()
	left, err := Read([]byte(a), "left.json")
	if err != nil {
		t.Fatal(err)
	}
	right, err := Read([]byte(b), "right.json")
	if err != nil {
		t.Fatal(err)
	}
	result, err := Compare(left, right, len(a), len(b))
	if err != nil {
		t.Fatal(err)
	}
	return result
}

func TestCompareIgnoresNamesAndTargetOrderButKeepsBranchSlots(t *testing.T) {
	const left = `{"targets":[{"name":"Cat","blocks":{
		"first":{"opcode":"event_whenflagclicked","topLevel":true,"next":"conditional"},
		"conditional":{"opcode":"control_if_else","inputs":{"CONDITION":[2,"test"],"SUBSTACK":[2,"motion"],"SUBSTACK2":[2,"looks"]}},
		"test":{"opcode":"operator_equals","inputs":{"OPERAND1":[3,[12,"score","v1"],[10,""]],"OPERAND2":[1,[10,"5"]]}},
		"motion":{"opcode":"motion_movesteps"},"looks":{"opcode":"looks_hide"}}},
		{"name":"Stage","isStage":true,"blocks":{"root":{"opcode":"event_whenflagclicked","topLevel":true}}}]}`
	const renamed = `{"targets":[{"name":"Scene","isStage":true,"blocks":{"start":{"opcode":"event_whenflagclicked","topLevel":true}}},
		{"name":"Fox","blocks":{
		"hide":{"opcode":"looks_hide"},"step":{"opcode":"motion_movesteps"},
		"compare":{"opcode":"operator_equals","inputs":{"OPERAND2":[1,[10,"20"]],"OPERAND1":[3,[12,"points","v2"],[10,""]]}},
		"check":{"opcode":"control_if_else","inputs":{"SUBSTACK2":[2,"hide"],"SUBSTACK":[2,"step"],"CONDITION":[2,"compare"]}},
		"begin":{"opcode":"event_whenflagclicked","topLevel":true,"next":"check"}}}]}`
	result := compareJSON(t, left, renamed)
	if result.Similarity != 1 || result.CodeCoverage != (MatchCoverage{6, 6, 6}) {
		t.Fatalf("renaming and reordering changed comparison: %+v", result)
	}
	best := result.Fragments[0]
	if !reflect.DeepEqual(best.Opcodes, []string{"event_whenflagclicked", "control_if_else"}) || best.Left.Target != "Cat" || best.Right.Target != "Fox" || best.InputCount != 3 {
		t.Fatalf("unexpected fragment: %+v", best)
	}
	swapped := strings.ReplaceAll(renamed, `"SUBSTACK2":[2,"hide"],"SUBSTACK":[2,"step"]`, `"SUBSTACK2":[2,"step"],"SUBSTACK":[2,"hide"]`)
	changed := compareJSON(t, left, swapped)
	if changed.OpcodeSimilarity != 1 || changed.CodeCoverage != (MatchCoverage{4, 6, 6}) || changed.StructureSimilarity >= 1 {
		t.Fatalf("swapping branch slots should affect structure: %+v", changed)
	}
}

func TestCompareFindsPartialCopiesWithDirectionalCounts(t *testing.T) {
	const chain = `{"name":"Script","blocks":{
		"a":{"opcode":"event_whenflagclicked","topLevel":true,"next":"b"},
		"b":{"opcode":"motion_movesteps","next":"c"},
		"c":{"opcode":"looks_say","next":"d"},
		"d":{"opcode":"sound_stopallsounds"}}}`
	left := `{"targets":[` + chain + `]}`
	right := `{"targets":[` + chain + `,` + strings.Replace(chain, "Script", "Duplicate", 1) + `]}`
	result := compareJSON(t, left, right)
	if result.CodeCoverage != (MatchCoverage{4, 4, 8}) || len(result.Fragments[0].Opcodes) != fragmentWidth || result.Fragments[0].Occurrences != 1 || result.Fragments[0].Right.Target != "Duplicate" {
		t.Fatalf("partial copy was not rated with directional counts: %+v", result)
	}
	if repeat := compareJSON(t, left, right); !reflect.DeepEqual(result, repeat) {
		t.Fatalf("comparison evidence order is inconsistent: %+v vs %+v", result, repeat)
	}
}

func TestCompareOverlappingAssetsAndEmptyCode(t *testing.T) {
	const left = `{"targets":[{"costumes":[{"name":"Zebra","assetId":"0123456789abcdEF0123456789ABCDEF"},{"name":"Ant","md5ext":"0123456789abcdef0123456789abcdef.svg"},{}],"sounds":[{"name":"Common name","assetId":"fedcba9876543210fedcba9876543210"}]}]}`
	const right = `{"targets":[{"costumes":[{"name":"Renamed","assetId":"0123456789abcdef0123456789abcdef"},{"name":"Noise","assetId":"fedcba9876543210fedcba9876543210"}],"sounds":[{"name":"Common name","assetId":"not-a-content-digest"}]}]}`
	result := compareJSON(t, left, right)
	if result.Similarity != 0 || len(result.Fragments) != 0 || result.CodeCoverage != (MatchCoverage{}) {
		t.Fatalf("empty code implied a match: %+v", result)
	}
	if result.AssetSimilarity == nil || *result.AssetSimilarity != 0.5 || result.AssetCoverage != (MatchCoverage{1, 2, 2}) {
		t.Fatalf("unexpected asset match summary: %+v", result)
	}
	if len(result.SharedAssets) != 1 || result.SharedAssets[0].LeftName != "Ant" || result.SharedAssets[0].RightName != "Renamed" || result.SharedAssets[0].Kind != "costume" {
		t.Fatalf("unexpected asset match evidence: %+v", result.SharedAssets)
	}
	noAssets := compareJSON(t, left, `{"targets":[{}]}`)
	if noAssets.AssetSimilarity != nil || noAssets.AssetCoverage != (MatchCoverage{0, 2, 0}) {
		t.Fatalf("assets without fingerprints implied meaningful similarity: %+v", noAssets)
	}
}

func TestCompareRetainsBlockOrderBeyondAdjacentPairs(t *testing.T) {
	makeChain := func(second, fourth string) string {
		data, err := json.Marshal(Project{Targets: []Target{{Blocks: map[string]json.RawMessage{
			"a": []byte(`{"opcode":"looks_say","next":"b"}`),
			"b": []byte(`{"opcode":"` + second + `","next":"c"}`),
			"c": []byte(`{"opcode":"looks_say","next":"d"}`),
			"d": []byte(`{"opcode":"` + fourth + `","next":"e"}`),
			"e": []byte(`{"opcode":"looks_say"}`),
		}}}})
		if err != nil {
			t.Fatal(err)
		}
		return string(data)
	}
	result := compareJSON(t, makeChain("motion_movesteps", "looks_hide"), makeChain("looks_hide", "motion_movesteps"))
	if result.OpcodeSimilarity != 1 || result.StructureSimilarity >= 0.5 {
		t.Fatalf("different sequences with identical adjacent pairs scored too highly: %+v", result)
	}
}

func TestCompareCapsEvidenceWithoutCappingCoverage(t *testing.T) {
	blocks := map[string]json.RawMessage{"step": []byte(`{"opcode":"motion_movesteps"}`)}
	for i := range maxEvidence * 2 {
		id := fmt.Sprintf("hat_%d", i)
		blocks[id] = json.RawMessage(fmt.Sprintf(`{"opcode":%q,"next":"step"}`, id))
	}
	project := &Project{Targets: []Target{{Blocks: blocks}}}
	result, err := Compare(project, project, 1, 1)
	if err != nil || result.CodeCoverage.Matched != len(blocks) || len(result.Fragments) != maxEvidence {
		t.Fatalf("unexpected evidence cap: %+v %v", result, err)
	}
	repeat, err := Compare(project, project, 1, 1)
	if err != nil || !reflect.DeepEqual(result.Fragments, repeat.Fragments) {
		t.Fatalf("evidence cap selected different fragments: %+v vs %+v %v", result.Fragments, repeat.Fragments, err)
	}
}
