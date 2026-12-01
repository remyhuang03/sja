package analyzer

import (
	"encoding/xml"
	"fmt"
	"slices"
	"strings"
	"testing"
)

func TestSVGReportOptions(t *testing.T) {
	report := Report{CategoryCount: map[string]int{"motion": 31}}
	for count := range 30 {
		report.CategoryCount[fmt.Sprintf("custom-%02d", count)] = count + 1
	}

	keys := svgCategoryKeys(report, SVGOptions{Mode: "top12", Order: "asc"})
	if len(keys) != 12 || keys[0] != "custom-19" || keys[len(keys)-1] != "motion" {
		t.Fatalf("unexpected ascending top categories: %v", keys)
	}
	keys = svgCategoryKeys(report, SVGOptions{Mode: "top24", Order: "none"})
	if len(keys) != 24 || !slices.IsSorted(keys) || slices.Contains(keys, "custom-00") {
		t.Fatalf("unexpected default top categories: %v", keys)
	}
	if keys := svgCategoryKeys(report, SVGOptions{Mode: "classic", Order: "none"}); len(keys) != 11 || keys[0] != "motion" {
		t.Fatalf("unexpected classic categories: %v", keys)
	}

	summary := string(SVG(report, SVGOptions{Mode: "summary", Theme: "light", Locale: "en"}))
	if !strings.Contains(summary, "#faf7ff") || strings.Contains(summary, "Categories") || strings.Contains(summary, "Motion") {
		t.Fatalf("unexpected light summary: %s", summary)
	}
	if labels := CategoryLabels(report, "en"); len(labels) != 1 || labels["motion"] != (CategoryLabel{"Motion", "#4c97ff"}) {
		t.Fatalf("unexpected labels: %v", labels)
	}
}

func TestSVGCategoryIDsRenderAsValidXML(t *testing.T) {
	id := "<script>\x00" + strings.Repeat("字", 32)
	report := Report{TotalBlockCount: 1, CategoryCount: map[string]int{id: 1}}
	data := SVG(report, SVGOptions{Mode: "top12"})
	var document struct{ XMLName xml.Name }
	if err := xml.Unmarshal(data, &document); err != nil {
		t.Fatalf("invalid SVG: %v", err)
	}
	if strings.Contains(string(data), "<script>") || !strings.Contains(string(data), "…") {
		t.Fatalf("missing category bounds: %s", data)
	}
}

func TestSVGStatsReproduceEveryVariant(t *testing.T) {
	report := Report{
		FileSize: 42, SpriteCount: 1, TotalBlockCount: 200, ValidBlockCount: 190,
		ExtraAssetCount: 3, TotalParagraphCount: 2, ValidParagraphCount: 1,
		CategoryCount: map[string]int{"motion": 1},
		Extensions:    []string{"private metadata"}, Format: "private metadata",
	}
	for index := range 35 {
		report.CategoryCount[fmt.Sprintf("custom-%02d", index)] = index + 1
	}
	stats := SVGStats(report)
	if len(stats.CategoryCount) > 35 || len(stats.Extensions) != 0 || stats.Format != "" {
		t.Fatalf("unbounded or unnecessary snapshot data: %+v", stats)
	}
	for _, mode := range []string{"top12", "top24", "classic", "summary"} {
		for _, order := range []string{"desc", "asc", "none"} {
			options := SVGOptions{Mode: mode, Order: order, Theme: "light", Details: "extended", Locale: "en"}
			if string(SVG(report, options)) != string(SVG(stats, options)) {
				t.Fatalf("compact snapshot changes %s / %s SVG", mode, order)
			}
		}
	}
	extended := string(SVG(stats, SVGOptions{Mode: "summary", Details: "extended", Locale: "en"}))
	for _, expected := range []string{"Project details", "Active blocks 95.0%", "Active scripts 50.0%", "Extensions 1", "Additional assets 3"} {
		if !strings.Contains(extended, expected) {
			t.Fatalf("extended metrics missing %q: %s", expected, extended)
		}
	}

}
