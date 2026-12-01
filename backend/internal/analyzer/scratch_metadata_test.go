package analyzer

import (
	"archive/zip"
	"bytes"
	"encoding/json"
	"slices"
	"strings"
	"testing"
)

func TestGandiAnalysis(t *testing.T) {
	manifest := `{
		"targets":[{"name":"Stage","isStage":true,"blocks":{
			"hat":{"opcode":"WitCatInput_keys","topLevel":true,"next":"action"},
			"action":{"opcode":"motionPlus_draw","inputs":{"VALUE":[2,"variable"],"LIST":[1,[13,"items","lists","inline-id"]]}},
			"variable":[12,"score","var-id","block-id"],
			"floating":[12,"score","var-id",20,100,"floating-id"],
			"unknown":{"opcode":"motionPlus_whenStarted","topLevel":true}
		}}],
		"extensions":["WitCatInput","WitCatInput","https://invalid.example/ext.js"],
		"extensionURLs":{"urlExtension":"data:application/javascript,throw new Error()"},
		"gandi":{"assets":[{"dataFormat":"py"},{"dataFormat":"json"}],
			"wildExtensions":{"file-key":{"id":"example.Gandi","url":"https://invalid.example/code.js"}}},
		"meta":{"platform":{"name":"Gandi"}}
	}`
	p, err := Read(scratchArchive(t, manifest), "gandi.sb3")
	if err != nil {
		t.Fatal(err)
	}
	report, err := Analyze(p, len(manifest))
	if err != nil {
		t.Fatal(err)
	}
	want := []string{"GandiPython", "WitCatInput", "example.Gandi", "motionPlus", "urlExtension"}
	if report.Format != "gandi" || report.ExtraAssetCount != 2 || !slices.Equal(report.Extensions, want) {
		t.Fatalf("unexpected Gandi metadata: %+v", report)
	}
	if report.TotalBlockCount != 6 || report.ValidBlockCount != 4 || report.TotalParagraphCount != 2 || report.ValidParagraphCount != 1 || report.CategoryCount["motionPlus"] != 2 || report.CategoryCount["data"] != 3 {
		t.Fatalf("unexpected Gandi block and script counts: %+v", report)
	}
	result, err := json.Marshal(report)
	if err != nil || strings.Contains(string(result), "invalid.example") || strings.Contains(string(result), "data:application") {
		t.Fatalf("report retained custom extension source: %s (%v)", result, err)
	}
}

func TestScratchFamilyHatFormats(t *testing.T) {
	hats := strings.Fields(extensionHatCatalog)
	if len(hats) == 0 {
		t.Fatal("extension hat catalog is empty")
	}
	for _, example := range []struct {
		filename, platform, format, opcode string
	}{
		{"scratch.json", "", "scratch3", "event_whenstageclicked"},
		{"ccw.cc3", "", "ccw", "CCWSugar_when"},
		{"tw.sb3", "TurboWarp", "turbowarp", hats[0]},
		{"pmod.pmp", "", "penguinmod", "event_whenkeyhit"},
	} {
		t.Run(example.format, func(t *testing.T) {
			manifest := `{"targets":[{"blocks":{"a":{"opcode":"` + example.opcode + `","topLevel":true}}}],"meta":{"platform":{"name":"` + example.platform + `"}}}`
			data := []byte(manifest)
			if !strings.HasSuffix(example.filename, ".json") {
				data = scratchArchive(t, manifest)
			}
			p, err := Read(data, example.filename)
			if err != nil {
				t.Fatal(err)
			}
			r, err := Analyze(p, len(data))
			if err != nil || r.Format != example.format || r.ValidParagraphCount != 1 {
				t.Fatalf("unexpected report: %+v (%v)", r, err)
			}
		})
	}
}

func scratchArchive(t *testing.T, manifest string) []byte {
	t.Helper()
	var data bytes.Buffer
	archive := zip.NewWriter(&data)
	file, err := archive.Create("project.json")
	if err != nil {
		t.Fatal(err)
	}
	if _, err := file.Write([]byte(manifest)); err != nil {
		t.Fatal(err)
	}
	if err := archive.Close(); err != nil {
		t.Fatal(err)
	}
	return data.Bytes()
}
