package analyzer

import (
	"bytes"
	"crypto/sha256"
	"encoding/hex"
	"encoding/json"
	"slices"
	"strings"
)

const fragmentWidth = 4
const maxEvidence = 12

type Comparison struct {
	Method              string             `json:"method"`
	Similarity          float64            `json:"similarity"`
	OpcodeSimilarity    float64            `json:"opcode_similarity"`
	StructureSimilarity float64            `json:"structure_similarity"`
	Left                Report             `json:"left"`
	Right               Report             `json:"right"`
	CodeCoverage        MatchCoverage      `json:"code_coverage"`
	AssetSimilarity     *float64           `json:"asset_similarity"`
	AssetCoverage       MatchCoverage      `json:"asset_coverage"`
	Fragments           []MatchingFragment `json:"fragments"`
	SharedAssets        []MatchingAsset    `json:"shared_assets"`
}

type MatchCoverage struct {
	Matched int `json:"matched"`
	Left    int `json:"left"`
	Right   int `json:"right"`
}

func (coverage MatchCoverage) dice() float64 {
	total := coverage.Left + coverage.Right
	if total == 0 {
		return 0
	}
	return float64(2*coverage.Matched) / float64(total)
}

type FragmentLocation struct {
	Target  string `json:"target"`
	BlockID string `json:"block_id"`
}

type MatchingFragment struct {
	Opcodes     []string         `json:"opcodes"`
	InputCount  int              `json:"input_count"`
	Occurrences int              `json:"occurrences"`
	Left        FragmentLocation `json:"left"`
	Right       FragmentLocation `json:"right"`
}

type MatchingAsset struct {
	Kind        string `json:"kind"`
	LeftName    string `json:"left_name"`
	RightName   string `json:"right_name"`
	Fingerprint string `json:"fingerprint"`
}

type fingerprint = [sha256.Size]byte

type codeFeatures struct {
	opcodes map[string]int
	anchors map[fingerprint]codeAnchor
	total   int
}

type codeAnchor struct {
	count  int
	inputs int
	chain  []string
	site   FragmentLocation
}

type blockShape struct {
	digest fingerprint
	inputs int
}

func Compare(a, b *Project, as, bs int) (Comparison, error) {
	comparison := Comparison{Method: "local-structure-dice-v2"}
	left := codeFeatures{opcodes: map[string]int{}, anchors: map[fingerprint]codeAnchor{}}
	right := codeFeatures{opcodes: map[string]int{}, anchors: map[fingerprint]codeAnchor{}}
	var err error
	comparison.Left, err = analyze(a, as, left.addTarget)
	if err != nil {
		return comparison, err
	}
	comparison.Right, err = analyze(b, bs, right.addTarget)
	if err != nil {
		return comparison, err
	}
	opcodes := MatchCoverage{Left: left.total, Right: right.total}
	for opcode, count := range left.opcodes {
		opcodes.Matched += min(count, right.opcodes[opcode])
	}
	comparison.OpcodeSimilarity = opcodes.dice()
	comparison.CodeCoverage, comparison.Fragments = matchCode(left, right)
	comparison.StructureSimilarity = comparison.CodeCoverage.dice()
	comparison.Similarity = (comparison.OpcodeSimilarity + 3*comparison.StructureSimilarity) / 4
	comparison.AssetCoverage, comparison.SharedAssets = matchAssets(a, b)
	if comparison.AssetCoverage.Left > 0 && comparison.AssetCoverage.Right > 0 {
		score := comparison.AssetCoverage.dice()
		comparison.AssetSimilarity = &score
	}
	return comparison, nil
}

func (features *codeFeatures) addTarget(target Target, blocks map[string]Block) {
	opcodes := make(map[string]fingerprint, len(blocks))
	for id, block := range blocks {
		if !block.Shadow {
			opcodes[id] = sha256.Sum256([]byte(block.Opcode))
		}
	}
	shapes := make(map[string]blockShape, len(opcodes))
	for id, opcode := range opcodes {
		shape, count := inputShape(blocks[id], opcode, opcodes)
		shapes[id] = blockShape{shape, count}
	}
	for id := range opcodes {
		features.total++
		features.opcodes[blocks[id].Opcode]++
		key, chain, length, inputCount := blockWindow(id, blocks, shapes)
		anchor := features.anchors[key]
		anchor.count++
		if length+inputCount > 1 && (anchor.chain == nil || earlierLocation(target.Name, id, anchor.site)) {
			anchor.chain = slices.Clone(chain[:length])
			anchor.inputs = inputCount
			anchor.site = FragmentLocation{Target: target.Name, BlockID: id}
		}
		features.anchors[key] = anchor
	}
}

func earlierLocation(target, id string, previous FragmentLocation) bool {
	return target < previous.Target || target == previous.Target && id < previous.BlockID
}

func inputShape(block Block, opcode fingerprint, opcodes map[string]fingerprint) (fingerprint, int) {
	if len(block.Inputs) == 0 || block.Opcode == "procedures_definition" {
		return opcode, 0
	}
	// Procedure call argument slots have generated IDs. Their reporter types form a multiset.
	generatedSlots := block.Opcode == "procedures_call"
	children := make([]fingerprint, 0, len(block.Inputs))
	for name, raw := range block.Inputs {
		child, ok := inputOpcode(raw, opcodes)
		if !ok {
			continue
		}
		if !generatedSlots {
			var slot [2 * sha256.Size]byte
			nameHash := sha256.Sum256([]byte(name))
			copy(slot[:], nameHash[:])
			copy(slot[sha256.Size:], child[:])
			child = sha256.Sum256(slot[:])
		}
		children = append(children, child)
	}
	if len(children) == 0 {
		return opcode, 0
	}
	slices.SortFunc(children, func(a, b fingerprint) int { return bytes.Compare(a[:], b[:]) })
	hash := sha256.New()
	hash.Write(opcode[:])
	for _, child := range children {
		hash.Write(child[:])
	}
	var shape fingerprint
	hash.Sum(shape[:0])
	return shape, len(children)
}

var variableFingerprint = sha256.Sum256([]byte("data_variable"))
var listFingerprint = sha256.Sum256([]byte("data_listcontents"))

func inputOpcode(raw json.RawMessage, opcodes map[string]fingerprint) (fingerprint, bool) {
	id, kind := inputReference(raw)
	if id != "" {
		child, ok := opcodes[id]
		return child, ok
	}
	switch kind {
	case 12:
		return variableFingerprint, true
	case 13:
		return listFingerprint, true
	default:
		return fingerprint{}, false
	}
}

// shortcut: local windows capture nearby structure; extend them if long-span matching is needed.
func blockWindow(id string, blocks map[string]Block, shapes map[string]blockShape) (fingerprint, [fragmentWidth]string, int, int) {
	var sequence [fragmentWidth * sha256.Size]byte
	var chain, visited [fragmentWidth]string
	length, inputCount := 0, 0
	for length < fragmentWidth && !slices.Contains(visited[:length], id) {
		shape, ok := shapes[id]
		if !ok {
			break
		}
		block := blocks[id]
		copy(sequence[length*sha256.Size:], shape.digest[:])
		chain[length] = block.Opcode
		visited[length] = id
		length++
		inputCount += shape.inputs
		if block.Next == nil {
			break
		}
		id = *block.Next
	}
	return sha256.Sum256(sequence[:length*sha256.Size]), chain, length, inputCount
}

func matchCode(left, right codeFeatures) (MatchCoverage, []MatchingFragment) {
	coverage := MatchCoverage{Left: left.total, Right: right.total}
	type rankedAnchor struct {
		key    fingerprint
		length int
		inputs int
	}
	compareRank := func(a, b rankedAnchor) int {
		if d := b.length - a.length; d != 0 {
			return d
		}
		if d := b.inputs - a.inputs; d != 0 {
			return d
		}
		return bytes.Compare(a.key[:], b.key[:])
	}
	var ranked [maxEvidence]rankedAnchor
	used := 0
	for key, anchor := range left.anchors {
		repeated := min(anchor.count, right.anchors[key].count)
		coverage.Matched += repeated
		if repeated == 0 || anchor.chain == nil {
			continue
		}
		candidate := rankedAnchor{key, len(anchor.chain), anchor.inputs}
		at, _ := slices.BinarySearchFunc(ranked[:used], candidate, compareRank)
		if at < len(ranked) {
			used = min(used+1, len(ranked))
			copy(ranked[at+1:used], ranked[at:used-1])
			ranked[at] = candidate
		}
	}
	fragments := make([]MatchingFragment, 0, used)
	for _, match := range ranked[:used] {
		l, r := left.anchors[match.key], right.anchors[match.key]
		preview := make([]string, len(l.chain))
		for i, opcode := range l.chain {
			preview[i] = evidenceText(opcode)
		}
		fragments = append(fragments, MatchingFragment{
			Opcodes: preview, InputCount: l.inputs, Occurrences: min(l.count, r.count),
			Left:  FragmentLocation{Target: evidenceText(l.site.Target), BlockID: evidenceText(l.site.BlockID)},
			Right: FragmentLocation{Target: evidenceText(r.site.Target), BlockID: evidenceText(r.site.BlockID)},
		})
	}
	return coverage, fragments
}

type assetKey struct {
	kind        string
	fingerprint string
}

func assetFeatures(project *Project) map[assetKey]string {
	assets := map[assetKey]string{}
	for _, target := range project.Targets {
		for _, group := range []struct {
			kind  string
			items []json.RawMessage
		}{{"costume", target.Costumes}, {"sound", target.Sounds}} {
			for _, raw := range group.items {
				var asset struct {
					Name        string `json:"name"`
					ContentHash string `json:"contentHash"`
					AssetID     string `json:"assetId"`
					MD5Ext      string `json:"md5ext"`
				}
				if json.Unmarshal(raw, &asset) != nil {
					continue
				}
				md5, _, _ := strings.Cut(asset.MD5Ext, ".")
				for _, digest := range []string{asset.ContentHash, md5, asset.AssetID} {
					if !validAssetHash(digest) {
						continue
					}
					key := assetKey{group.kind, strings.ToLower(digest)}
					if previous, exists := assets[key]; !exists || previous == "" || asset.Name != "" && asset.Name < previous {
						assets[key] = asset.Name
					}
					break
				}
			}
		}
	}
	return assets
}

func validAssetHash(value string) bool {
	switch len(value) {
	case 32, 40, 64:
		var decoded [sha256.Size]byte
		_, err := hex.Decode(decoded[:], []byte(value))
		return err == nil
	default:
		return false
	}
}

func matchAssets(a, b *Project) (MatchCoverage, []MatchingAsset) {
	left, right := assetFeatures(a), assetFeatures(b)
	coverage := MatchCoverage{Left: len(left), Right: len(right)}
	keys := make([]assetKey, 0)
	for key := range left {
		if _, found := right[key]; found {
			keys = append(keys, key)
		}
	}
	coverage.Matched = len(keys)
	slices.SortFunc(keys, func(a, b assetKey) int {
		if d := strings.Compare(a.kind, b.kind); d != 0 {
			return d
		}
		return strings.Compare(a.fingerprint, b.fingerprint)
	})
	assets := make([]MatchingAsset, 0, min(len(keys), maxEvidence))
	for _, key := range keys[:cap(assets)] {
		assets = append(assets, MatchingAsset{
			Kind: key.kind, Fingerprint: key.fingerprint,
			LeftName: evidenceText(left[key]), RightName: evidenceText(right[key]),
		})
	}
	return coverage, assets
}

func evidenceText(value string) string {
	const maxTextBytes = 128
	if len(value) <= maxTextBytes {
		return value
	}
	return strings.ToValidUTF8(value[:maxTextBytes], "") + "…"
}
