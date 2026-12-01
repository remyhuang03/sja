# Project formats

Upload files exported locally from the editor. Analysis and comparison use the same reader, with a 48 MiB limit per file. For project archives, the reader opens only the root `project.json`, with a 64 MiB expanded limit. Project code, extension code, and remote asset URLs are treated as data.

| Editor | Files | Analysis |
| --- | --- | --- |
| Scratch 3 | `.sb3`, `.json` | Targets, scripts, block families, costumes, and sounds |
| CCW and Gandi IDE | `.cc3`, `.sb3`, `.json` | Scratch blocks and metadata, Gandi asset descriptors and wild extension IDs |
| TurboWarp | `.sb3`, `.json` | Scratch blocks, editor metadata, extension IDs and known event blocks |
| PenguinMod | `.pmp`, `.json` | Current local ZIP export and its project manifest |
| Codemao Kitten and Kitten 4 | `.bcm`, `.bcm4`, `.json` | Classic and Kitten 4 block graphs, including legacy Blockly XML exports |
| Codemao Kitten N | `.bcmkn`, `.bcmknk`, `.bcmknh`, `.json` | N, Kids, and hardware-mode source JSON with connected block statistics |

The report shows extension IDs from the project manifest and from observed block prefixes. The active-script count starts at recognized event blocks and procedure definitions. Private and dynamically generated extension events may lack the metadata needed to count them as entry points. Gandi assets such as Python source are counted as assets. Codemao CoCo and Nemo use separate formats. Platform is inferred from saved metadata, with the file extension used as a fallback where it identifies the editor.

The comparison uses local opcode and input structure. Differences in opcode names between editors can reduce reported matches. Media matching uses available fingerprints in the manifest or inline source. Shared templates and default media can also produce matches. See the [comparison API notes](../backend/README.md#api).

## Extension catalog updates

GitHub Actions checks the public Gandi IDE and TurboWarp extension galleries each Monday. The extractor reads static JavaScript syntax for published extension IDs and event opcodes. It tests the resulting catalog and opens or updates a pull request when the catalog changes. The pull request records the exact upstream revisions. Run `node scripts/sync-extension-catalog.mjs` after `npm ci` to refresh it locally.

## Upstream references

- Scratch 3 data shapes and extension model. [Scratch VM serializer](https://github.com/scratchfoundation/scratch-vm/blob/develop/src/serialization/sb3.js) and [extension documentation](https://github.com/scratchfoundation/scratch-vm/blob/develop/docs/extensions.md).
- Gandi IDE uses SB3 with additional metadata. [CCW export FAQ](https://dev.ccw.site/f94a1985b24a452683464b6892118d6e), [Gandi VM serializer](https://github.com/Gandi-IDE/scratch-vm/blob/ef381d8c9df1ee7610a08a70ecbc138447fc0212/src/serialization/sb3.js), and [Gandi payload](https://github.com/Gandi-IDE/scratch-vm/blob/ef381d8c9df1ee7610a08a70ecbc138447fc0212/src/util/gandi.js).
- TurboWarp serialization and PenguinMod's local downloader. [TurboWarp VM](https://github.com/TurboWarp/scratch-vm/blob/2581df398903fc680ce8b7838c73f2f02d675084/src/serialization/sb3.js) and [PenguinMod GUI](https://github.com/PenguinMod/penguinmod.github.io/blob/230827c6c8a698d0dbc2f624199d7373668817a8/src/containers/sb3-downloader.jsx).
- Extension catalog sources. [Gandi IDE gallery](https://github.com/Gandi-IDE/custom-extension/tree/main/extensions) and [TurboWarp gallery](https://github.com/TurboWarp/extensions/tree/master/extensions).
- Codemao local exports and example templates. [Kitten documentation](https://docs.codemao.cn/kitten/en/knowledge/kitten.html), [Kitten 4 tutorial](https://kitten4.codemao.cn/?guide_id=4), [Kitten N editor](https://kn.codemao.cn/editor), and [Kitten N template](https://creation.codemao.cn/neko/bcm/kn-default-h-0.13.1.bcmkn).
