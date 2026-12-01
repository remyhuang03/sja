package analyzer

import (
	"crypto/sha256"
	"encoding/base64"
	"encoding/hex"
	"encoding/json"
	"encoding/xml"
	"errors"
	"fmt"
	"io"
	"maps"
	"slices"
	"strings"
)

var (
	errNotKitten    = errors.New("不是有效的编程猫作品")
	errKittenBlocks = errors.New("编程猫积木数据无效")
)

type kittenDocument struct {
	ApplicationVersion string `json:"application_version"`
	Theatre            *struct {
		Scenes map[string]kittenTarget `json:"scenes"`
		Actors map[string]kittenTarget `json:"actors"`
		Styles map[string]kittenAsset  `json:"styles"`
	} `json:"theatre"`
	Audio map[string]kittenAsset `json:"audio"`
	MIDI  json.RawMessage        `json:"midimusic"`
}

type kittenTarget struct {
	Name       string          `json:"name"`
	ScreenName string          `json:"screen_name"`
	Styles     []string        `json:"styles"`
	XML        string          `json:"blocksXML"`
	Graph      *kittenGraph    `json:"block_data_json"`
	Scripts    []*kittenNBlock `json:"-"`
}

type kittenAsset struct {
	Name string `json:"name"`
	URL  string `json:"url"`
}

type kittenGraph struct {
	Blocks map[string]struct {
		Type   string `json:"type"`
		Shadow bool   `json:"is_shadow"`
		Parent string `json:"parent_id"`
	} `json:"blocks"`
	Connections map[string]map[string]struct {
		Type      string `json:"type"`
		Input     string `json:"input_name"`
		InputType string `json:"input_type"`
	} `json:"connections"`
}

func isKittenFormat(format string) bool {
	return format == "kitten" || format == "kitten4" || format == "kitten-n"
}

func readKitten(data []byte, extension string) (*Project, error) {
	var doc kittenDocument
	if err := json.Unmarshal(data, &doc); err != nil {
		return nil, errNotKitten
	}
	if doc.Theatre == nil || (doc.Theatre.Scenes == nil && doc.Theatre.Actors == nil) {
		return nil, errNotKitten
	}
	format := "kitten"
	if strings.HasPrefix(doc.ApplicationVersion, "4.") || (doc.ApplicationVersion == "" && extension == ".bcm4") {
		format = "kitten4"
	}
	p, err := newKittenProject(format, doc.Theatre.Scenes, doc.Theatre.Actors, doc.Theatre.Styles, doc.Audio)
	if err != nil {
		return nil, err
	}
	// Kitten4 stores MIDI compositions separately from sampled sounds.
	var midi []discardedJSON
	if json.Unmarshal(doc.MIDI, &midi) == nil {
		p.extraAssetCount = len(midi)
	}
	return p, nil
}

func newKittenProject(format string, scenes, actors map[string]kittenTarget, styles, sounds map[string]kittenAsset) (*Project, error) {
	p := &Project{Format: format, Targets: []Target{}}
	costumes := make(map[string]json.RawMessage, len(styles))
	for id, style := range styles {
		costumes[id] = kittenAssetMetadata(style)
	}
	left := MaxBlocks
	for index, targets := range []map[string]kittenTarget{scenes, actors} {
		for _, id := range slices.Sorted(maps.Keys(targets)) {
			native := targets[id]
			t := Target{IsStage: index == 0, Name: native.Name}
			if t.IsStage && native.ScreenName != "" {
				t.Name = native.ScreenName
			}
			if t.Name == "" {
				t.Name = id
			}
			var blocks map[string]Block
			var err error
			switch {
			case format == "kitten-n":
				blocks, err = readKittenNScripts(native.Scripts, left)
			case native.Graph != nil:
				p.Format = "kitten4"
				blocks, err = native.Graph.toBlocks(left)
			default:
				blocks, err = readKittenXML(native.XML, left)
			}
			if err != nil {
				return nil, err
			}
			left -= len(blocks)
			t.Blocks = kittenEncodeBlocks(blocks)
			for _, style := range native.Styles {
				if cost, ok := costumes[style]; ok {
					t.Costumes = append(t.Costumes, cost)
				}
			}
			p.Targets = append(p.Targets, t)
		}
	}

	if len(p.Targets) > 0 {
		for _, id := range slices.Sorted(maps.Keys(sounds)) {
			p.Targets[0].Sounds = append(p.Targets[0].Sounds, kittenAssetMetadata(sounds[id]))
		}
	}
	return p, nil
}

func kittenAssetMetadata(asset kittenAsset) json.RawMessage {
	metadata := struct {
		Name        string `json:"name,omitempty"`
		ContentHash string `json:"contentHash,omitempty"`
	}{Name: asset.Name}
	if media, payload, ok := strings.Cut(asset.URL, ","); ok && strings.HasPrefix(media, "data:") && strings.HasSuffix(media, ";base64") && payload != "" {
		h := sha256.New()
		decoded := base64.NewDecoder(base64.StdEncoding, strings.NewReader(payload))
		if _, err := io.Copy(h, decoded); err == nil {
			metadata.ContentHash = hex.EncodeToString(h.Sum(nil))
		}
	}
	raw, _ := json.Marshal(metadata)
	return raw
}

func kittenEncodeBlocks(blocks map[string]Block) map[string]json.RawMessage {
	encoded := make(map[string]json.RawMessage, len(blocks))
	for id, block := range blocks {
		encoded[id], _ = json.Marshal(block)
	}
	return encoded
}

func (g *kittenGraph) toBlocks(limit int) (map[string]Block, error) {
	if len(g.Blocks) > limit {
		return nil, fmt.Errorf("积木数量超过 %d", MaxBlocks)
	}
	blocks := make(map[string]Block, len(g.Blocks))
	for id, native := range g.Blocks {
		if id == "" || native.Type == "" {
			return nil, errKittenBlocks
		}
		_, hasParent := g.Blocks[native.Parent]
		blocks[id] = newKittenBlock(native.Type, native.Shadow, !hasParent)
	}
	for parent, children := range g.Connections {
		if _, exists := blocks[parent]; !exists {
			continue
		}
		for _, child := range slices.Sorted(maps.Keys(children)) {
			if _, exists := blocks[child]; !exists {
				continue
			}
			link := children[child]
			if link.Type == "next" {
				linkKittenBlock(blocks, parent, child, "", "next")
			} else if link.Type == "input" {
				linkKittenBlock(blocks, parent, child, link.Input, link.InputType)
			} else {
				continue
			}
			// Load after linking so even a malformed self-loop cannot lose its edge.
			nested := blocks[child]
			nested.TopLevel = false
			blocks[child] = nested
		}
	}
	return blocks, nil
}

func readKittenXML(fragment string, limit int) (map[string]Block, error) {
	type element struct {
		kind, blockID, slot string
	}
	decoder := xml.NewDecoder(strings.NewReader(fragment))
	blocks := map[string]Block{}
	var stack []element
	for {
		token, err := decoder.Token()
		if err == io.EOF {
			return blocks, nil
		}
		if err != nil {
			return nil, errKittenBlocks
		}
		switch token := token.(type) {
		case xml.StartElement:
			e := element{kind: token.Name.Local}
			var parent element
			if len(stack) > 0 {
				parent = stack[len(stack)-1]
			}
			switch e.kind {
			case "block":
				// The editor may reuse shadow IDs, including IDs of actual blocks.
				// Default values do not contribute to the block graph or its counts.
				top := len(stack) == 0 || (len(stack) == 1 && parent.kind == "xml")
				if !top && parent.blockID == "" {
					break
				}
				var opcode string
				for _, attr := range token.Attr {
					switch attr.Name.Local {
					case "id":
						e.blockID = attr.Value
					case "type":
						opcode = attr.Value
					}
				}
				_, duplicate := blocks[e.blockID]
				if e.blockID == "" || opcode == "" || duplicate {
					return nil, errKittenBlocks
				}
				if len(blocks) >= limit {
					return nil, fmt.Errorf("积木数量超过 %d", MaxBlocks)
				}
				blocks[e.blockID] = newKittenBlock(opcode, false, top)
				if !top {
					linkKittenBlock(blocks, parent.blockID, e.blockID, parent.slot, parent.kind)
				}
			case "next", "statement", "value":
				if parent.kind != "block" {
					break
				}
				e.blockID = parent.blockID
				for _, attr := range token.Attr {
					if attr.Name.Local == "name" {
						e.slot = attr.Value
					}
				}
			}
			stack = append(stack, e)
		case xml.EndElement:
			stack = stack[:len(stack)-1]
		}
	}
}

func linkKittenBlock(blocks map[string]Block, parent, child, slot, kind string) {
	b := blocks[parent]
	if kind == "next" {
		if b.Next == nil || (!blocks[child].Shadow && blocks[*b.Next].Shadow) {
			b.Next = &child
		}
	} else {
		if b.Inputs == nil {
			b.Inputs = map[string]json.RawMessage{}
		}
		slot = kind + ":" + slot
		if _, exists := b.Inputs[slot]; !exists || !blocks[child].Shadow {
			b.Inputs[slot], _ = json.Marshal([]any{2, child})
		}
	}
	blocks[parent] = b
}

func newKittenBlock(opcode string, shadow, top bool) Block {
	category, hat := kittenBlockCategory(opcode)
	return Block{Opcode: "kitten." + opcode, Shadow: shadow, TopLevel: top, RootHat: hat, NativeCategory: category}
}

func kittenBlockCategory(opcode string) (string, bool) {
	switch opcode {
	case "when", "self_listen", "self_listen_with_param", "self_on_tap",
		"sprite_on_tap", "clone_start_when_cloned", "backdrop_on_change", "event_when_program_start",
		"event_whenclick", "event_whenkeypressed", "when_key_pressed":
		return "event", true
	case "wait", "break", "stop", "restart", "tell", "sync_tell", "warp", "mirror", "dispose", "dispose_clone":
		return "control", false
	case "bump", "get", "get_2", "get_3":
		return "sensing", false
	case "text":
		return "operator", false
	}
	switch {
	case strings.HasPrefix(opcode, "on_"), strings.HasPrefix(opcode, "start_"):
		return "event", true
	case strings.HasPrefix(opcode, "procedures_"):
		return "procedures", strings.Contains(opcode, "_def")
	}
	for _, group := range kittenCategories {
		for _, prefix := range group.prefixes {
			if strings.HasPrefix(opcode, prefix) {
				return group.name, false
			}
		}
	}
	// shortcut: Unknown Kitten opcodes are grouped under Other, add families after verifying their categories.
	return "other", false
}

var kittenCategories = []struct {
	name     string
	prefixes []string
}{
	{"motion", []string{"move_", "self_move_", "self_go_", "self_glide_", "self_point_", "self_rotate", "self_face_", "self_change_position", "self_set_position", "self_change_coordinate", "self_set_rotation", "set_direction", "coordinate_of_", "get_orientation", "allow_rotate", "self_bounce_"}},
	{"looks", []string{"self_set_effect", "self_change_effect", "self_dialog", "self_change_style", "self_prev_next_style", "self_next_style", "self_appear", "self_disappear", "self_hide", "self_show", "self_set_size", "self_change_scale", "self_gradually_", "set_scale", "set_width_height_scale", "add_width_height_scale", "clear_all_effects", "set_sprite_style", "set_costume", "set_top_bottom_layer", "set_theatre_layer", "self_change_layer", "get_styles", "style_of_", "appearance_of_"}},
	{"sound", []string{"play_audio", "stop_audio", "stop_all_audio", "sound_", "audio_", "get_play_audio", "self_set_volume", "self_change_volume"}},
	{"music", []string{"music_", "midimusic_", "play_midimusic"}},
	{"event", []string{"self_broadcast", "broadcast_", "received_broadcast", "switch_to_screen", "set_screen_transition"}},
	{"control", []string{"controls_", "repeat_", "wait_", "traverse_", "clone_"}},
	{"sensing", []string{"bump_", "out_of_boundary", "self_out_of_boundary", "distance_", "self_distance_", "is_key_", "key_", "mouse_", "get_mouse_", "timer", "get_answer", "self_ask", "ask_"}},
	{"operator", []string{"math_", "logic_", "text_", "string_", "compare_", "random", "shadow_text", "shadow_number"}},
	{"data", []string{"variables_", "variable_", "change_variable", "list_", "lists_", "dict_", "data_", "cloud_"}},
	{"pen", []string{"pen_", "self_pen_", "self_set_pen_", "self_change_pen_", "draw_", "brush_", "clear_drawing", "set_layer_with_pen"}},
	{"box2d", []string{"physics_", "self_enable_physics", "self_set_restitution", "self_set_mass", "set_velocity", "set_force"}},
}
