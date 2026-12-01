package analyzer

import (
	_ "embed"
	"encoding/json"
	"path/filepath"
	"slices"
	"strings"
)

//go:embed data/extension_hats.txt
var extensionHatCatalog string

var extensionHats = func() map[string]bool {
	hats := make(map[string]bool)
	for _, opcode := range strings.Fields(extensionHatCatalog) {
		hats[opcode] = true
	}
	return hats
}()

type scratchMetadata struct {
	extraAssetCount int
}

// discardedJSON keeps extension identifiers without retaining embedded JavaScript or URLs.
type discardedJSON struct{}

func (*discardedJSON) UnmarshalJSON([]byte) error { return nil }

func readScratchMetadata(data []byte, filename string, p *Project) {
	var metadata struct {
		Meta struct {
			Platform struct{ Name string }
		}
		ExtensionURLs map[string]discardedJSON `json:"extensionURLs"`
		Gandi         *struct {
			Assets []struct {
				DataFormat string `json:"dataFormat"`
			}
			WildExtensions map[string]struct{ ID string } `json:"wildExtensions"`
		}
	}
	// Older exports may omit optional metadata, and its shape can differ among editors.
	_ = json.Unmarshal(data, &metadata)
	extension := strings.ToLower(filepath.Ext(filename))
	p.Format = "scratch3"
	switch platform := strings.ToLower(metadata.Meta.Platform.Name); {
	case metadata.Gandi != nil || platform == "gandi" || platform == "gandi ide":
		p.Format = "gandi"
	case platform == "penguinmod" || extension == ".pmp":
		p.Format = "penguinmod"
	case platform == "turbowarp":
		p.Format = "turbowarp"
	case platform == "ccw" || extension == ".cc3":
		p.Format = "ccw"
	}
	for id := range metadata.ExtensionURLs {
		p.Extensions = append(p.Extensions, id)
	}
	if metadata.Gandi != nil {
		p.extraAssetCount = len(metadata.Gandi.Assets)
		for _, asset := range metadata.Gandi.Assets {
			if strings.EqualFold(asset.DataFormat, "py") {
				p.Extensions = append(p.Extensions, "GandiPython")
				break
			}
		}
		for key, extension := range metadata.Gandi.WildExtensions {
			id := extension.ID
			if id == "" {
				id = key
			}
			p.Extensions = append(p.Extensions, id)
		}
	}
	p.Extensions = slices.DeleteFunc(p.Extensions, func(id string) bool { return !validExtensionID(id) })
	slices.Sort(p.Extensions)
	p.Extensions = slices.Compact(p.Extensions)
}

const maxExtensionIDLength = 128

func validExtensionID(id string) bool {
	if len(id) == 0 || len(id) > maxExtensionIDLength || strings.ContainsRune("._-", rune(id[0])) {
		return false
	}
	for _, c := range id {
		if c >= 'a' && c <= 'z' || c >= 'A' && c <= 'Z' || c >= '0' && c <= '9' || c == '-' || c == '_' || c == '.' {
			continue
		}
		return false
	}
	return true
}

func isScratchCoreCategory(category string) bool {
	switch category {
	case "argument", "ccw", "colour", "control", "data", "event", "looks", "math", "motion", "operator", "procedures", "sensing", "sound", "other":
		return true
	default:
		return false
	}
}

func categoryForOpcode(opcode string, declared map[string]bool) (string, bool) {
	if strings.HasPrefix(opcode, "argument_reporter_") || opcode == "ccw_hat_parameter" {
		return "procedures", false
	}
	// Find the longest declared or catalogued prefix at a separator. Legacy CCW
	// opcodes can use dots, and some extension IDs contain dots or underscores.
	for i := min(len(opcode)-1, maxExtensionIDLength); i > 0; i-- {
		if opcode[i] == '_' || opcode[i] == '.' {
			id := opcode[:i]
			if declared[id] || categories[id] != nil {
				return id, !isScratchCoreCategory(id)
			}
		}
	}
	if id, _, ok := strings.Cut(opcode, "_"); ok && validExtensionID(id) {
		return id, !isScratchCoreCategory(id)
	}
	if _, rest, ok := strings.Cut(opcode, "."); ok {
		if i := strings.IndexByte(rest, '.'); i >= 0 {
			id := opcode[:len(opcode)-len(rest)+i]
			if validExtensionID(id) {
				return id, !isScratchCoreCategory(id)
			}
		}
	}
	if declared[opcode] || categories[opcode] != nil {
		return opcode, !isScratchCoreCategory(opcode)
	}
	return "other", false
}

func isEntryBlock(p *Project, b Block) bool {
	if isKittenFormat(p.Format) {
		return b.RootHat
	}
	switch b.Opcode {
	case "event_whenstageclicked", "event_whentouchingobject", "speech2text_whenIHearHat":
		return true
	case "event_always", "event_whenanything", "event_whenjavascript", "event_whenkeyhit", "event_whenmousescrolled":
		return p.Format == "penguinmod"
	}
	return strings.HasPrefix(blockTypes[b.Opcode], "top") || extensionHats[b.Opcode]
}
