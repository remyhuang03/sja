package analyzer

import (
	"embed"
	"encoding/csv"
	"slices"
)

//go:embed data/*.csv
var catalog embed.FS
var blockTypes = map[string]string{}
var categories = map[string][]string{}

func init() {
	for name, dest := range map[string]bool{"blocks_release.csv": true, "category_report_format.csv": false} {
		f, err := catalog.Open("data/" + name)
		if err != nil {
			panic(err)
		}
		rows, err := csv.NewReader(f).ReadAll()
		f.Close()
		if err != nil {
			panic(err)
		}
		for _, row := range rows {
			if len(row) >= 3 {
				if dest {
					blockTypes[row[0]] = row[2]
				} else {
					categories[row[0]] = row[1:]
				}
			}
		}
	}
}

type Report struct {
	CoreVersion         string         `json:"core_version"`
	FileSize            int            `json:"file_size"`
	SpriteCount         int            `json:"sprite_count"`
	CostumeCount        int            `json:"costume_count"`
	SoundCount          int            `json:"sound_count"`
	ValidParagraphCount int            `json:"valid_paragraph_count"`
	TotalParagraphCount int            `json:"total_paragraph_count"`
	ValidBlockCount     int            `json:"valid_block_count"`
	TotalBlockCount     int            `json:"total_block_count"`
	CategoryCount       map[string]int `json:"category_count"`
	Format              string         `json:"format,omitempty"`
	Extensions          []string       `json:"extensions,omitempty"`
	ExtensionCount      int            `json:"extension_count,omitempty"`
	ExtraAssetCount     int            `json:"extra_asset_count,omitempty"`
}

func Analyze(p *Project, size int) (Report, error) {
	return analyze(p, size, nil)
}

func analyze(p *Project, size int, visitTarget func(Target, map[string]Block)) (Report, error) {
	r := Report{CoreVersion: "go-analyze-2", FileSize: size, CategoryCount: map[string]int{}, Format: p.Format, ExtraAssetCount: p.extraAssetCount}
	declared := make(map[string]bool, len(p.Extensions))
	used := make(map[string]bool, len(p.Extensions))
	for _, id := range p.Extensions {
		declared[id] = true
		if !isScratchCoreCategory(id) {
			used[id] = true
		}
	}
	kitten := isKittenFormat(p.Format)
	for _, t := range p.Targets {
		if !t.IsStage {
			r.SpriteCount++
		}
		r.CostumeCount += len(t.Costumes)
		r.SoundCount += len(t.Sounds)
		blocks, floating, err := decodeBlocks(t)
		if err != nil {
			return r, err
		}
		r.TotalBlockCount += floating
		r.CategoryCount["data"] += floating
		// Traverse valid roots first; sets prevent cycles and shared inputs from double counting.
		valid := map[string]int{}
		queue := []string{}
		for id, b := range blocks {
			if b.TopLevel && !b.Shadow {
				r.TotalParagraphCount++
				if isEntryBlock(p, b) {
					r.ValidParagraphCount++
					queue = append(queue, id)
				}
			}
		}
		for len(queue) > 0 {
			id := queue[len(queue)-1]
			queue = queue[:len(queue)-1]
			if _, seen := valid[id]; seen {
				continue
			}
			b, ok := blocks[id]
			if !ok {
				continue
			}
			refs, variables := references(b)
			valid[id] = variables
			for _, ref := range refs {
				if _, seen := valid[ref]; !seen {
					queue = append(queue, ref)
				}
			}
		}
		for id, b := range blocks {
			variables, active := valid[id]
			if !b.Shadow {
				r.TotalBlockCount++
				category, extension := categoryForOpcode(b.Opcode, declared)
				if kitten {
					if b.NativeCategory != "" {
						category = b.NativeCategory
					}
				} else if extension {
					used[category] = true
				}
				r.CategoryCount[category]++
				if active {
					r.ValidBlockCount++
				}
			}
			if active {
				r.ValidBlockCount += variables
			} else {
				_, variables = references(b)
			}
			r.TotalBlockCount += variables
			r.CategoryCount["data"] += variables
		}
		if visitTarget != nil {
			visitTarget(t, blocks)
		}
	}
	for id := range used {
		r.Extensions = append(r.Extensions, id)
	}
	slices.Sort(r.Extensions)
	r.ExtensionCount = len(r.Extensions)
	return r, nil
}
