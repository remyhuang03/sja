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
	if !strings.Contains(summary, "#f7f4ff") || strings.Contains(summary, "Categories") || strings.Contains(summary, "Motion") {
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
