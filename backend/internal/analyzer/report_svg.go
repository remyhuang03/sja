package analyzer

import (
	"fmt"
	"html"
	"slices"
	"sort"
	"strings"

	"github.com/remyhuang03/sja/backend/internal/localize"
)

type SVGOptions struct {
	Mode    string
	Order   string
	Theme   string
	Details string
	Locale  string
}

type CategoryLabel struct {
	Label string `json:"label"`
	Color string `json:"color"`
}

func CategoryLabels(report Report, locale string) map[string]CategoryLabel {
	labels := make(map[string]CategoryLabel)
	for id, count := range report.CategoryCount {
		if category := categories[id]; count > 0 && len(category) >= 2 {
			labels[id] = CategoryLabel{Label: localize.Text(locale, category[0]), Color: "#" + category[1]}
		}
	}
	return labels
}

var classicCategoryKeys = []string{"motion", "looks", "sound", "event", "control", "sensing", "operator", "data", "procedures", "pen", "canvas"}

// SVGStats keeps just the verified values needed to reproduce any image layout.
func SVGStats(report Report) Report {
	counts := make(map[string]int, 24+len(classicCategoryKeys))
	for _, keys := range [][]string{svgCategoryKeys(report, SVGOptions{Mode: "top24"}), classicCategoryKeys} {
		for _, key := range keys {
			counts[key] = report.CategoryCount[key]
		}
	}
	return Report{
		FileSize: report.FileSize, SpriteCount: report.SpriteCount, CostumeCount: report.CostumeCount,
		SoundCount: report.SoundCount, TotalBlockCount: report.TotalBlockCount, ValidBlockCount: report.ValidBlockCount,
		TotalParagraphCount: report.TotalParagraphCount, ValidParagraphCount: report.ValidParagraphCount, CategoryCount: counts,
		ExtensionCount: max(report.ExtensionCount, len(report.Extensions)), ExtraAssetCount: report.ExtraAssetCount,
	}
}

func svgCategoryKeys(report Report, options SVGOptions) []string {
	if options.Mode == "summary" {
		return nil
	}
	var keys []string
	if options.Mode == "classic" {
		keys = slices.Clone(classicCategoryKeys)
	} else {
		for key, count := range report.CategoryCount {
			if count > 0 {
				keys = append(keys, key)
			}
		}
		capacity := 12
		if options.Mode == "top24" {
			capacity = 24
		}
		sort.Slice(keys, func(i, j int) bool {
			if report.CategoryCount[keys[i]] == report.CategoryCount[keys[j]] {
				return keys[i] < keys[j]
			}
			return report.CategoryCount[keys[i]] > report.CategoryCount[keys[j]]
		})
		keys = keys[:min(len(keys), capacity)]
	}
	if options.Order == "none" {
		if options.Mode != "classic" {
			slices.Sort(keys)
		}
	} else {
		sort.SliceStable(keys, func(i, j int) bool {
			a, b := report.CategoryCount[keys[i]], report.CategoryCount[keys[j]]
			if a == b {
				return keys[i] < keys[j]
			}
			if options.Order == "asc" {
				return a < b
			}
			return a > b
		})
	}
	return keys
}

// A project-provided category ID may contain long text or characters invalid in XML.
func svgCategoryLabel(label string) string {
	label = strings.Map(func(r rune) rune {
		if (r < 0x20 && r != '\n' && r != '\r' && r != '\t') || r == 0xFFFE || r == 0xFFFF {
			return '�'
		}
		if r == '\n' || r == '\r' || r == '\t' {
			return ' '
		}
		return r
	}, label)
	count := 0
	for offset := range label {
		if count == 16 {
			label = label[:offset] + "…"
			break
		}
		count++
	}
	return html.EscapeString(label)
}

func SVG(report Report, options SVGOptions) []byte {
	keys := svgCategoryKeys(report, options)
	text := func(message string) string { return html.EscapeString(localize.Text(options.Locale, message)) }
	background, line, foreground, muted, track, accent := "#211933", "#51436a", "#f6f0ff", "#c9bddc", "#3b2e51", "#bc9af9"
	if options.Theme == "light" {
		background, line, foreground, muted, track, accent = "#faf7ff", "#ded5ec", "#1d152b", "#5b506c", "#ece3f7", "#6c2bca"
	}

	height := 222
	if len(keys) > 0 {
		height = 248 + len(keys)*28
	}
	detailsHeight := 0
	if options.Details == "extended" {
		detailsHeight = 84
		height += detailsHeight
	}
	var b strings.Builder
	fmt.Fprintf(&b, `<svg xmlns="http://www.w3.org/2000/svg" width="720" height="%d" viewBox="0 0 720 %d" role="img"><title>%s</title><rect width="720" height="%d" fill="%s"/><g font-family="system-ui, sans-serif" fill="%s">`, height, height, text("SJA 作品分析报告"), height, background, foreground)
	size := fmt.Sprintf("%d B", report.FileSize)
	if report.FileSize >= 1<<20 {
		size = fmt.Sprintf("%.2f MiB", float64(report.FileSize)/(1<<20))
	}
	fmt.Fprintf(&b, `<text x="32" y="52" font-size="26" font-weight="700">%s</text><text x="32" y="80" font-size="14" fill="%s">%s · %s %d · %s %d · %s %d</text>`, text("SJA 作品分析报告"), muted, size, text("角色"), report.SpriteCount, text("造型与背景"), report.CostumeCount, text("音效"), report.SoundCount)
	fmt.Fprintf(&b, `<path d="M32 103H688 M32 196H688 M360 103V196" fill="none" stroke="%s"/>`, line)
	for i, metric := range []struct {
		label  string
		total  int
		active int
	}{
		{"积木", report.TotalBlockCount, report.ValidBlockCount},
		{"脚本", report.TotalParagraphCount, report.ValidParagraphCount},
	} {
		x := 32 + i*352
		fmt.Fprintf(&b, `<text x="%d" y="136" font-size="14" fill="%s">%s</text><text x="%d" y="173" font-size="30" font-weight="650">%d</text><text x="%d" y="172" text-anchor="end" font-size="14" fill="%s">%s %d</text>`, x, muted, text(metric.label), x, metric.total, x+304, accent, text("有效"), metric.active)
	}
	if detailsHeight > 0 {
		fmt.Fprintf(&b, `<text x="32" y="227" font-size="14" font-weight="600">%s</text>`, text("工程详情"))
		fmt.Fprintf(&b, `<text x="32" y="252" font-size="14" fill="%s">%s %s · %s %s</text>`, muted,
			text("有效积木率"), svgCoverage(report.ValidBlockCount, report.TotalBlockCount),
			text("有效脚本率"), svgCoverage(report.ValidParagraphCount, report.TotalParagraphCount))
		fmt.Fprintf(&b, `<text x="32" y="275" font-size="14" fill="%s">%s %d · %s %d</text>`, muted,
			text("扩展数量"), max(report.ExtensionCount, len(report.Extensions)), text("附加素材"), report.ExtraAssetCount)
	}
	if len(keys) > 0 {
		fmt.Fprintf(&b, `<text x="32" y="%d" font-size="14" font-weight="600" fill="%s">%s</text>`, 227+detailsHeight, muted, text("分类统计"))
	}
	for i, key := range keys {
		label := key
		if category := categories[key]; len(category) > 0 {
			label = localize.Text(options.Locale, category[0])
		}
		y := 254 + detailsHeight + i*28
		count := report.CategoryCount[key]
		width := 0
		if count > 0 && report.TotalBlockCount > 0 {
			width = max(3, 378*count/report.TotalBlockCount)
		}
		fmt.Fprintf(&b, `<text x="32" y="%d" font-size="13">%s</text><rect x="243" y="%d" width="378" height="8" rx="4" fill="%s"/><rect x="243" y="%d" width="%d" height="8" rx="4" fill="%s"/><text x="688" y="%d" text-anchor="end" font-size="13">%d</text>`, y, svgCategoryLabel(label), y-9, track, y-9, width, accent, y, count)
	}
	b.WriteString(`</g></svg>`)
	return []byte(b.String())
}

func svgCoverage(active, total int) string {
	if total == 0 {
		return "—"
	}
	return fmt.Sprintf("%.1f%%", 100*float64(active)/float64(total))
}
