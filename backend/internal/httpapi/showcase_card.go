package httpapi

import (
	"bytes"
	"crypto/sha256"
	"encoding/xml"
	"fmt"
	"net/http"
	"regexp"
	"strings"
	"time"
	"unicode"

	"github.com/remyhuang03/sja/backend/internal/localize"
)

var markdownLabel = regexp.MustCompile(`!?\[([^\]\n]*)\]\([^\)\n]*\)`)
var markdownMark = strings.NewReplacer("**", "", "__", "", "~~", "", "`", "")

func showcaseExcerpt(markdown string) string {
	var lines []string
	inFence := false
	for line := range strings.SplitSeq(markdown, "\n") {
		line = strings.TrimSpace(line)
		if strings.HasPrefix(line, "```") || strings.HasPrefix(line, "~~~") {
			inFence = !inFence
			continue
		}
		if inFence || line == "" {
			continue
		}
		line = strings.TrimLeft(line, "#>*+- \t")
		line = markdownLabel.ReplaceAllString(line, "$1")
		line = markdownMark.Replace(line)
		if line != "" {
			lines = append(lines, line)
		}
	}
	return strings.Join(strings.Fields(strings.Join(lines, " ")), " ")
}

func splitCardLine(text string, limit int) (string, string) {
	units, lastSpace := 0, 0
	for index, char := range text {
		width := 1
		switch {
		case unicode.Is(unicode.Mn, char) || unicode.Is(unicode.Me, char) || char == '\u200d':
			width = 0
		case unicode.In(char, unicode.Han, unicode.Hiragana, unicode.Katakana, unicode.Hangul),
			0x3000 <= char && char <= 0x303f, 0xff01 <= char && char <= 0xff60, char >= 0x1f300:
			width = 2
		}
		if units+width > limit {
			if lastSpace > index/2 {
				index = lastSpace
			}
			return strings.TrimSpace(text[:index]), strings.TrimSpace(text[index:])
		}
		if unicode.IsSpace(char) {
			lastSpace = index
		}
		units += width
	}
	return text, ""
}

func clipCardLine(text string, limit int) string {
	if _, remainder := splitCardLine(text, limit); remainder == "" {
		return text
	}
	clipped, _ := splitCardLine(text, limit-1)
	return clipped + "…"
}

func renderShowcaseCard(title, description, latest string, count int, locale string) []byte {
	var card bytes.Buffer
	card.WriteString(`<svg xmlns="http://www.w3.org/2000/svg" width="720" height="224" viewBox="0 0 720 224" role="img"><title>`)
	_ = xml.EscapeText(&card, []byte(title))
	card.WriteString(`</title><rect x="0.5" y="0.5" width="719" height="223" rx="20" fill="#fffcf4" stroke="#d9d1c1"/><rect x="30" y="24" width="36" height="4" rx="2" fill="#184f41"/><g font-family="system-ui,sans-serif">`)
	text := func(start, content string) {
		card.WriteString(start)
		_ = xml.EscapeText(&card, []byte(content))
		card.WriteString("</text>")
	}
	text(`<text x="30" y="61" font-size="28" font-weight="700" fill="#171e1a">`, clipCardLine(title, 39))
	line, remainder := splitCardLine(showcaseExcerpt(description), 74)
	if line != "" {
		text(`<text x="30" y="105" font-size="17" fill="#555b51">`, line)
	}
	if remainder != "" {
		text(`<text x="30" y="132" font-size="17" fill="#555b51">`, clipCardLine(remainder, 74))
	}
	if latest != "" {
		card.WriteString(`<path d="M30 159H690" stroke="#d9d1c1"/>`)
		text(`<text x="30" y="190" font-size="15" font-weight="600" fill="#184f41">`, clipCardLine(fmt.Sprintf(localize.Text(locale, "最新版本 %s"), latest), 55))
		if count == 1 {
			text(`<text x="690" y="190" text-anchor="end" font-size="15" fill="#555b51">`, localize.Text(locale, "1 份报告"))
		} else if count > 1 {
			text(`<text x="690" y="190" text-anchor="end" font-size="15" fill="#555b51">`, fmt.Sprintf(localize.Text(locale, "%d 份报告"), count))
		}
	}
	card.WriteString("</g></svg>")
	return card.Bytes()
}

func (s *Server) showcaseCard(w http.ResponseWriter, r *http.Request) {
	id := showcaseID(w, r)
	if id == "" {
		return
	}
	if s.Store == nil {
		fail(w, http.StatusServiceUnavailable, "数据库尚未就绪")
		return
	}
	title, description, latest, count, err := s.Store.ShowcaseCard(r.Context(), id)
	if !s.showcaseResult(w, err) {
		return
	}
	svg := renderShowcaseCard(title, description, latest, count, localize.Locale(r))
	reportHeaders(w, "no-cache")
	w.Header().Set("ETag", fmt.Sprintf(`W/"%x"`, sha256.Sum256(svg)))
	w.Header().Add("Vary", "Cookie, X-SJA-Locale")
	http.ServeContent(w, r, "card.svg", time.Time{}, bytes.NewReader(svg))
}
