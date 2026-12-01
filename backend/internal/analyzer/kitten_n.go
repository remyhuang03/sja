package analyzer

import (
	"encoding/json"
	"fmt"
	"maps"
	"slices"
)

type kittenNTarget struct {
	Name       string          `json:"name"`
	ScreenName string          `json:"screenName"`
	Styles     []string        `json:"styles"`
	Scripts    []*kittenNBlock `json:"nekoBlockJsonList"`
}

type kittenNBlock struct {
	ID         string                   `json:"id"`
	Type       string                   `json:"type"`
	Shadow     bool                     `json:"is_shadow"`
	Next       *kittenNBlock            `json:"next"`
	Inputs     map[string]*kittenNBlock `json:"inputs"`
	Statements map[string]*kittenNBlock `json:"statements"`
}

func readKittenN(data []byte) (*Project, error) {
	var doc struct {
		Scenes struct {
			Entries map[string]kittenNTarget `json:"scenesDict"`
		} `json:"scenes"`
		Actors struct {
			Entries map[string]kittenNTarget `json:"actorsDict"`
		} `json:"actors"`
		Procedures struct {
			Entries map[string]kittenNTarget `json:"proceduresDict"`
		} `json:"procedures"`
		Styles struct {
			Entries map[string]kittenAsset `json:"stylesDict"`
		} `json:"styles"`
		Audios struct {
			Entries map[string]kittenAsset `json:"audiosDict"`
		} `json:"audios"`
	}
	if err := json.Unmarshal(data, &doc); err != nil {
		return nil, errNotKitten
	}
	if doc.Scenes.Entries == nil && doc.Actors.Entries == nil {
		return nil, errNotKitten
	}
	scenes := projectKittenNTargets(doc.Scenes.Entries)
	actors := projectKittenNTargets(doc.Actors.Entries)
	if keys := slices.Sorted(maps.Keys(scenes)); len(keys) > 0 {
		// Generated procedures live in separate workspaces and are shared by all actors.
		scene := scenes[keys[0]]
		for _, id := range slices.Sorted(maps.Keys(doc.Procedures.Entries)) {
			scene.Scripts = append(scene.Scripts, doc.Procedures.Entries[id].Scripts...)
		}
		scenes[keys[0]] = scene
	}
	return newKittenProject("kitten-n", scenes, actors, doc.Styles.Entries, doc.Audios.Entries)
}

func projectKittenNTargets(targets map[string]kittenNTarget) map[string]kittenTarget {
	projected := make(map[string]kittenTarget, len(targets))
	for id, target := range targets {
		projected[id] = kittenTarget{Name: target.Name, ScreenName: target.ScreenName, Styles: target.Styles, Scripts: target.Scripts}
	}
	return projected
}

func readKittenNScripts(scripts []*kittenNBlock, limit int) (map[string]Block, error) {
	type edge struct {
		child              *kittenNBlock
		parent, slot, kind string
	}
	blocks := map[string]Block{}
	pending := make([]edge, 0, len(scripts))
	for _, block := range scripts {
		pending = append(pending, edge{child: block})
	}
	for len(pending) > 0 {
		item := pending[len(pending)-1]
		pending = pending[:len(pending)-1]
		native := item.child
		if native == nil {
			continue
		}
		_, duplicate := blocks[native.ID]
		if native.ID == "" || native.Type == "" || duplicate {
			return nil, errKittenBlocks
		}
		if len(blocks) >= limit {
			return nil, fmt.Errorf("积木数量超过 %d", MaxBlocks)
		}
		blocks[native.ID] = newKittenBlock(native.Type, native.Shadow, item.parent == "")
		if item.parent != "" {
			linkKittenBlock(blocks, item.parent, native.ID, item.slot, item.kind)
		}
		if native.Next != nil {
			pending = append(pending, edge{child: native.Next, parent: native.ID, kind: "next"})
		}
		for name, value := range native.Inputs {
			pending = append(pending, edge{child: value, parent: native.ID, slot: name, kind: "value"})
		}
		for name, body := range native.Statements {
			pending = append(pending, edge{child: body, parent: native.ID, slot: name, kind: "statement"})
		}
	}
	return blocks, nil
}
