package analyzer

import (
	"archive/zip"
	"bytes"
	"encoding/json"
	"errors"
	"fmt"
	"io"
	"path/filepath"
	"strings"
)

const MaxFileSize = 48 << 20
const MaxJSONSize = 64 << 20
const MaxBlocks = 200000

type Project struct {
	Targets    []Target `json:"targets"`
	Extensions []string `json:"extensions"`
	Format     string   `json:"-"`
	scratchMetadata
}
type Target struct {
	IsStage  bool                       `json:"isStage"`
	Name     string                     `json:"name"`
	Blocks   map[string]json.RawMessage `json:"blocks"`
	Costumes []json.RawMessage          `json:"costumes"`
	Sounds   []json.RawMessage          `json:"sounds"`
}
type Block struct {
	Opcode         string                     `json:"opcode"`
	Next           *string                    `json:"next"`
	TopLevel       bool                       `json:"topLevel"`
	Shadow         bool                       `json:"shadow"`
	Inputs         map[string]json.RawMessage `json:"inputs"`
	RootHat        bool                       `json:"kittenHat,omitempty"`
	NativeCategory string                     `json:"kittenCategory,omitempty"`
}

// ProjectFileExtension returns the accepted, lowercase suffix of a project filename.
func ProjectFileExtension(filename string) string {
	extension := strings.ToLower(filepath.Ext(filename))
	switch extension {
	case ".sb3", ".cc3", ".pmp", ".bcm", ".bcm4", ".bcmkn", ".bcmknk", ".bcmknh", ".json":
		return extension
	default:
		return ""
	}
}

// Read finds only the root project.json when opening a project archive.
func Read(data []byte, filename string) (*Project, error) {
	if len(data) > MaxFileSize {
		return nil, errors.New("文件超过 48 MiB")
	}
	extension := ProjectFileExtension(filename)
	archive := false
	switch extension {
	case "":
		return nil, errors.New("作品文件扩展名不受支持")
	case ".sb3", ".cc3", ".pmp":
		archive = true
	case ".json":
	default:
		archive = bytes.HasPrefix(data, []byte("PK"))
	}
	if archive {
		var err error
		data, err = readProjectJSON(data)
		if err != nil {
			return nil, err
		}
	}
	data = bytes.TrimPrefix(data, []byte{0xef, 0xbb, 0xbf})
	if extension == ".bcm" || extension == ".bcm4" {
		return readKitten(data, extension)
	}
	if extension == ".bcmkn" || extension == ".bcmknk" || extension == ".bcmknh" {
		return readKittenN(data)
	}
	var p Project
	if err := json.Unmarshal(data, &p); err != nil {
		return nil, errors.New("不是有效的 Scratch 3 JSON 文件")
	}
	if p.Targets == nil {
		if extension == ".json" {
			kitten, err := readKitten(data, extension)
			if err != errNotKitten {
				return kitten, err
			}
			kitten, err = readKittenN(data)
			if err != errNotKitten {
				return kitten, err
			}
		}
		return nil, errors.New("作品缺少 targets")
	}
	count := 0
	for _, t := range p.Targets {
		count += len(t.Blocks)
	}
	if count > MaxBlocks {
		return nil, fmt.Errorf("积木数量超过 %d", MaxBlocks)
	}
	readScratchMetadata(data, filename, &p)
	return &p, nil
}

func readProjectJSON(data []byte) ([]byte, error) {
	z, err := zip.NewReader(bytes.NewReader(data), int64(len(data)))
	if err != nil {
		return nil, errors.New("作品压缩包无效")
	}
	var project *zip.File
	for _, f := range z.File {
		if f.Name == "project.json" {
			if project != nil {
				return nil, errors.New("压缩包包含重复的 project.json")
			}
			project = f
		}
	}
	if project == nil {
		return nil, errors.New("压缩包缺少 project.json")
	}
	if project.UncompressedSize64 > MaxJSONSize {
		return nil, errors.New("解压后的 project.json 超过 64 MiB")
	}
	r, err := project.Open()
	if err != nil {
		return nil, errors.New("读取 project.json 失败")
	}
	defer r.Close()
	data, err = io.ReadAll(io.LimitReader(r, MaxJSONSize+1))
	if err != nil {
		return nil, errors.New("读取 project.json 失败")
	}
	if len(data) > MaxJSONSize {
		return nil, errors.New("解压后的 project.json 超过 64 MiB")
	}
	return data, nil
}

func decodeBlocks(t Target) (map[string]Block, int, error) {
	blocks := make(map[string]Block, len(t.Blocks))
	floating := 0
	for id, raw := range t.Blocks {
		if len(raw) > 0 && raw[0] == '[' {
			var a []json.RawMessage
			var kind int
			if json.Unmarshal(raw, &a) != nil || len(a) < 2 || json.Unmarshal(a[0], &kind) != nil {
				return nil, 0, errors.New("变量积木格式无效")
			}
			if kind == 12 || kind == 13 {
				if len(a) < 3 || len(a) > 6 {
					return nil, 0, errors.New("变量积木格式无效")
				}
				// Gandi can append a block ID with or without the two workspace coordinates.
				if len(a) >= 5 {
					floating++
					continue
				}
				opcode := "data_variable"
				if kind == 13 {
					opcode = "data_listcontents"
				}
				blocks[id] = Block{Opcode: opcode}
			}
			continue
		}
		var b Block
		if json.Unmarshal(raw, &b) != nil || b.Opcode == "" {
			return nil, 0, errors.New("积木缺少 opcode")
		}
		blocks[id] = b
	}
	return blocks, floating, nil
}

// references returns actual block references and inline variable/list reporters.
func references(b Block) ([]string, int) {
	refs := []string{}
	variables := 0
	if b.Next != nil {
		refs = append(refs, *b.Next)
	}
	if b.Opcode == "procedures_definition" {
		return refs, variables
	}
	for _, raw := range b.Inputs {
		ref, primitive := inputReference(raw)
		if ref != "" {
			refs = append(refs, ref)
		} else if primitive == 12 || primitive == 13 {
			variables++
		}
	}
	return refs, variables
}

func inputReference(raw json.RawMessage) (string, int) {
	// The optional third element is an obscured shadow and cannot change the active input.
	var input [2]json.RawMessage
	var kind int
	if json.Unmarshal(raw, &input) != nil || len(input[1]) == 0 || json.Unmarshal(input[0], &kind) != nil {
		return "", 0
	}
	if kind < 1 || kind > 3 {
		return "", kind
	}
	var ref string
	if json.Unmarshal(input[1], &ref) == nil && ref != "" {
		return ref, 0
	}
	var literal [1]json.RawMessage
	var primitive int
	if json.Unmarshal(input[1], &literal) == nil && len(literal[0]) > 0 {
		_ = json.Unmarshal(literal[0], &primitive)
	}
	return "", primitive
}
