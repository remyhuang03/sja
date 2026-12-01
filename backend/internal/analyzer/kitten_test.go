package analyzer

import (
	"archive/zip"
	"bytes"
	"crypto/sha256"
	"encoding/json"
	"fmt"
	"strings"
	"testing"
)

const kittenXMLFixture = `{
  "application_version":"3.8.11",
  "theatre":{
    "scenes":{"stage":{"screen_name":"Screen","styles":["background"]}},
		"styles":{"background":{"name":"Gradient","url":"data:image/png;base64,YQ=="}},
    "actors":{"cat":{"name":"Cat","styles":["background"],"blocksXML":"<xml><variables/><block type='start_on_click' id='hat'><next><block type='controls_if' id='if'><value name='IF'><shadow type='text' id='hat'/><block type='logic_compare' id='condition'/></value><statement name='THEN'><block type='self_move_to' id='body'/></statement></block></next></block><block type='self_appear' id='unused'/></xml>"}}
  },
  "audio":{"sound":{"url":"https://example.invalid/sound.wav"}}
}`

const kittenGraphFixture = `{
  "application_version":"4.11.20",
  "theatre":{
    "scenes":{"stage":{"screen_name":"Screen","styles":["background"]}},
		"styles":{"background":{"name":"Gradient","url":"data:image/png;base64,YQ=="}},
    "actors":{"cat":{"name":"Cat","styles":["background"],"block_data_json":{
      "blocks":{"hat":{"type":"start_on_click"},"if":{"type":"controls_if","parent_id":"hat"},"text":{"type":"text","is_shadow":true},"condition":{"type":"logic_compare"},"body":{"type":"self_move_to"},"unused":{"type":"self_appear"}},
      "connections":{"hat":{"if":{"type":"next"}},"if":{"text":{"type":"input","input_name":"IF","input_type":"value"},"condition":{"type":"input","input_name":"IF","input_type":"value"},"body":{"type":"input","input_name":"THEN","input_type":"statement"}}}
    }}}
  },
  "audio":{"sound":{"url":"https://example.invalid/sound.wav"}}
}`

const kittenNFixture = `{
  "projectName":"Example",
  "scenes":{"scenesDict":{"stage":{"screenName":"Screen","styles":["background"]}}},
		"styles":{"stylesDict":{"background":{"name":"Gradient","url":"data:image/png;base64,YQ=="}}},
  "actors":{"actorsDict":{"cat":{"name":"Cat","styles":["background"],"nekoBlockJsonList":[
    {"id":"hat","type":"start_on_click","next":{"id":"if","type":"controls_if","inputs":{"IF":{"id":"condition","type":"logic_compare"}},"statements":{"THEN":{"id":"body","type":"self_move_to"}}}},
    {"id":"unused","type":"self_appear"}
  ]}}},
  "audios":{"audiosDict":{"sound":{"url":"https://example.invalid/sound.wav"}}}
}`

func TestKittenFormats(t *testing.T) {
	var packed bytes.Buffer
	archive := zip.NewWriter(&packed)
	entry, err := archive.Create("project.json")
	if err != nil {
		t.Fatal(err)
	}
	if _, err := entry.Write([]byte(kittenGraphFixture)); err != nil {
		t.Fatal(err)
	}
	if err := archive.Close(); err != nil {
		t.Fatal(err)
	}
	wantCategories := map[string]int{"event": 1, "control": 1, "operator": 1, "motion": 1, "looks": 1}
	for _, test := range []struct {
		filename, data, format string
	}{
		{"classic.bcm", kittenXMLFixture, "kitten"},
		{"older.bcm4", strings.Replace(kittenXMLFixture, "3.8.11", "4.5.2", 1), "kitten4"},
		{"graph.bcm4", kittenGraphFixture, "kitten4"},
		{"packed.bcm4", packed.String(), "kitten4"},
		{"neko.bcmkn", kittenNFixture, "kitten-n"},
		{"kids.bcmknk", kittenNFixture, "kitten-n"},
		{"hardware.bcmknh", kittenNFixture, "kitten-n"},
		{"content.json", kittenGraphFixture, "kitten4"},
		{"neko.json", kittenNFixture, "kitten-n"},
	} {
		t.Run(test.filename, func(t *testing.T) {
			p, err := Read([]byte(test.data), test.filename)
			if err != nil {
				t.Fatal(err)
			}
			report, err := Analyze(p, len(test.data))
			if err != nil {
				t.Fatal(err)
			}
			if report.Format != test.format || report.SpriteCount != 1 || report.CostumeCount != 2 || report.SoundCount != 1 ||
				report.ValidParagraphCount != 1 || report.TotalParagraphCount != 2 || report.ValidBlockCount != 4 || report.TotalBlockCount != 5 {
				t.Fatalf("unexpected report: %+v", report)
			}
			for category, want := range wantCategories {
				if report.CategoryCount[category] != want {
					t.Fatalf("unexpected category counts: %+v", report.CategoryCount)
				}
			}
			var media struct {
				Name   string `json:"name"`
				Digest string `json:"contentHash"`
			}
			if err := json.Unmarshal(p.Targets[0].Costumes[0], &media); err != nil || media.Name != "Gradient" || media.Digest != fmt.Sprintf("%x", sha256.Sum256([]byte("a"))) {
				t.Fatalf("unexpected asset metadata: %+v, %v", media, err)
			}
		})
	}
}

func TestKittenRejectsMalformedBlocks(t *testing.T) {
	for _, test := range []struct {
		filename, data string
	}{
		{"invalid.bcm", `{"theatre":{"scenes":{"stage":{"blocksXML":"<block"}}}}`},
		{"invalid.bcm4", `{"theatre":{"scenes":{"stage":{"block_data_json":{"blocks":{"bad":{}}}}}}}`},
		{"invalid.bcmkn", `{"scenes":{"scenesDict":{"stage":{"nekoBlockJsonList":[{"type":"start_on_click"}]}}}}`},
	} {
		if _, err := Read([]byte(test.data), test.filename); err != errKittenBlocks {
			t.Errorf("%s: expected invalid block error, got %v", test.filename, err)
		}
	}
	if _, err := readKittenXML("<block id='one' type='start_on_click'/>", 0); err == nil {
		t.Fatal("accepted a block beyond the limit")
	}
}

func TestKittenComparisonAcrossSerializers(t *testing.T) {
	classic, err := Read([]byte(kittenXMLFixture), "classic.bcm")
	if err != nil {
		t.Fatal(err)
	}
	for name, input := range map[string]string{"current.bcm4": kittenGraphFixture, "modern.bcmkn": kittenNFixture} {
		t.Run(name, func(t *testing.T) {
			reexported, err := Read([]byte(input), name)
			if err != nil {
				t.Fatal(err)
			}
			result, err := Compare(classic, reexported, len(kittenXMLFixture), len(input))
			if err != nil || result.CodeCoverage.Matched != 5 || result.Similarity != 1 || result.AssetSimilarity == nil || *result.AssetSimilarity != 1 {
				t.Fatalf("source structures should match across serializations: %+v %v", result, err)
			}
		})
	}
}

func TestKittenNProcedureWorkspace(t *testing.T) {
	data := []byte(`{
	  "scenes":{"scenesDict":{"stage":{"name":"Screen"}}},
	  "procedures":{"proceduresDict":{"function":{"nekoBlockJsonList":[
	    {"id":"def","type":"procedures_2_defnoreturn","statements":{"STACK":{"id":"wait","type":"wait"}}}
	  ]}}}
	}`)
	p, err := Read(data, "procedures.bcmkn")
	if err != nil {
		t.Fatal(err)
	}
	r, err := Analyze(p, len(data))
	if err != nil || r.ValidBlockCount != 2 || r.ValidParagraphCount != 1 || r.SpriteCount != 0 {
		t.Fatalf("procedure definition and body should be analyzed: %+v %v", r, err)
	}
}
