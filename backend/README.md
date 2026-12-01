# SJA Plus Go backend

## Architecture

The backend uses Go's `net/http` package and the pgx PostgreSQL connection pool. Its runtime requires no Node.js, Python, MySQL, or external SVG tools.

| Package | Responsibility |
| --- | --- |
| `internal/analyzer` | Bounded project parsing, block statistics, SVG reports, structural comparison |
| `internal/httpapi` | HTTP routing, upload validation, authentication, private history, and published project pages |
| `internal/store` | PostgreSQL queries, review and session transactions, embedded versioned migrations |
| `internal/mailer` | Local SMTP relay and TLS SMTP delivery |
| `internal/localize` | Simplified Chinese, Traditional Chinese, English, and Japanese API/report messages |

Analysis has no mutable request state shared across requests. Iterative traversal handles cycles and shared inputs. ZIP parsing reads only the root `project.json`, without extracting assets. Limits are 48 MiB per source file, 64 MiB for expanded JSON, and 200,000 blocks. Analysis, comparison, and image decoding share two processing slots; excess requests receive HTTP 429. Images are decoded, checked for dimensions, and re-encoded as PNG.

Submissions and published projects share one database. Reviews lock the application row before updating status and creating the showcase entry in one transaction. A unique constraint prevents duplicate publication. Review endpoints require `Authorization: Bearer <ADMIN_TOKEN>`. Internal database errors and disk paths are not exposed to clients.

## Run

Use [`compose.yaml`](../compose.yaml) at the repository root to start PostgreSQL, backend, and frontend together.

Standalone development requires Go 1.27 and PostgreSQL 18:

```sh
export DATABASE_URL='postgresql://sja:password@localhost:5432/sja?sslmode=disable'
export ADMIN_TOKEN="$(openssl rand -hex 32)"
go run .
```

Optional variables are `BACKEND_PORT` (default `8080`) and `DATA_DIR` (default `./var`). A database URL is required. If no administrator key is configured, review endpoints return HTTP 503. Configured keys must contain at least 32 characters. Migrations run automatically on startup. The container runs as a non-root user and stores persistent files under `/data`.

Accepted original projects from analysis and comparison are retained privately for 30 days under `uploads`, then removed by an hourly cleanup task. Multipart temporary files are cleaned when requests finish. SVG reports are retained permanently under `reports`; they have no automatic expiration. Showcase images remain in persistent storage. Sources are saved with random server-generated names and mode `0600`, and have no public download route. Analysis sources share the identifier in their report filename; comparison pairs share an identifier with `_original` and `_compared` suffixes.

## API

| Method | Path | Request and response |
| --- | --- | --- |
| GET | `/api/healthz` | Process liveness |
| GET | `/api/readyz` | PostgreSQL readiness |
| POST | `/api/v2/analyze` | Multipart `file`, optional `is_sort`, `is_high_rank_cate`, and `report_theme`. Returns a report URL in `token`, statistics in `report`, and display labels and colors in `category_labels`. |
| GET | `/api/report-img?stamp=...` | SVG report |
| POST | `/api/v2/compare` | Multipart `original`, `compared`; returns similarity and both reports in `data` |
| POST | `/api/v2/project-display-apply` | Multipart `meta` JSON, `cover`, `avatar`; returns HTTP 201 and an application ID |
| GET | `/api/v2/projects-display?n=5` | Latest approved projects; `n` is 1–100 |
| GET | `/api/v2/project-display-review?limit=20&offset=0` | Administrator-only application list, newest first |
| POST | `/api/v2/project-display-review` | Administrator JSON: `id`, `status`, `notes` |
| GET | `/api/media/{id}/{file}` | Image: `cover.png` or `avatar.png` |

Sort options are `desc` (default), `asc`, and `none`. Category modes are `top12` (default), `top24`, `classic`, and `summary`. Legacy `0` and `1` values remain accepted. Themes are `dark` (default) and `light`. Active scripts begin at event hats or custom block definitions recognized by the block catalog. Physical blocks unreachable from active scripts still count toward the total.

The `sja_locale` cookie selects `zh`, `zh-Hant`, `en`, or `ja`, with Chinese as the default. API clients can send `X-SJA-Locale` when no valid cookie is present. Error messages, submission/review confirmations, and generated SVG reports use that locale. Reports retain their original language. User-submitted names, descriptions, and review notes are never automatically translated.

Example `meta`:

```json
{
  "project_name": "Sample project",
  "author_name": "Example author",
  "author_link": "https://scratch.mit.edu/users/example",
  "brief": "A sample project",
  "links": [{"platform": "scratch", "url": "https://scratch.mit.edu/projects/123", "is_default": true}]
}
```

Covers are limited to 5 MiB; avatars to 2 MiB. Accepted formats are JPEG, PNG, and WebP, with each side at most 4096 pixels and at most 12,000,000 pixels total. Provide 1–10 project links and exactly one default. Reviews transition only from `pending` to `approved` or `rejected`; repeated reviews return HTTP 409. Rejections require notes.

Comparison matches normalized local block fingerprints. Each non-shadow object block anchors a window of up to four consecutive blocks. The fingerprint keeps opcode order and the opcodes and input slots of immediate branch and reporter children, including inline variable/list reporters. IDs, names, editor coordinates, and literal values are ignored. Custom procedure call arguments contribute a multiset of child opcodes because their input slots have generated IDs. The code score weights multiset Dice of block types at 25% and structural fingerprints at 75%. Directional coverage gives the number of matched fingerprints against each project's total, with repeated fingerprints counted at most as often as they occur on both sides. [Winnowing paper](https://theory.stanford.edu/~aiken/publications/papers/sigmod03.pdf) · [JPlag paper](https://www.jucs.org/jucs_8_11/finding_plagiarisms_among_a/Prechelt_L.html)

A single block can contribute to the score, while evidence lists require at least two consecutive blocks or one block with a non-shadow input. Evidence windows can overlap. Review sample locations and shared templates before drawing conclusions, especially for short scripts, common tutorials, and samples from different editors with different block vocabularies. Empty code has no matching evidence. Costume and sound fingerprint matches are separate. The comparison uses manifest hashes or digests normalized by the format adapter. It reports media coverage when fingerprints exist and a media score only when both sides have usable fingerprints. The analyzer does not open archived media, fetch remote assets, or verify the assets named by the manifest. [Scratch 3 manifest schema](https://github.com/scratchfoundation/scratch-parser/blob/master/lib/sb3_definitions.json)

## Tests and releases

```sh
go vet ./...
go test -race ./...
TEST_DATABASE_URL='postgresql://sja:password@localhost:5432/sja_test?sslmode=disable' go test -race ./...
```

Database integration tests skip when `TEST_DATABASE_URL` is unset. They create and clean isolated schemas and verify repeatable migrations, concurrent review, and consistent publication. Use a dedicated test database. GitHub Actions provides PostgreSQL, runs all checks, and deploys verified `main` commits.

Frontend and backend communicate through same-origin `/api`. See the [deployment guide](../deploy/README.md) and [project format reference](../docs/project-formats.md).

## Email accounts and private history

Accounts are optional. Anonymous analysis preserves the existing response and adds a `save_token` when account services are configured. The token and an HttpOnly browser cookie authorize explicitly saving that analysis for 30 days. A signed-in upload binds its token to that account. Otherwise the first successful save or version attachment binds the token. The browser can save two concurrent initial analyses independently. Public report links do not grant permission to save a copy to an account.

| Method | Path | Request and response |
| --- | --- | --- |
| GET | `/api/account` | `{email, available}`. The email is null before sign-in. |
| POST | `/api/auth/code` | JSON `{email}`. Valid addresses get the same HTTP 202 response across cooldown and rate-limit outcomes. |
| POST | `/api/auth/session` | JSON `{email, code}`. Success returns the email and sets a session cookie. |
| DELETE | `/api/auth/session` | Revokes the current session and clears its cookie. |
| GET | `/api/history?before=...` | The next page of up to 50 private reports. Use the returned `next_cursor` as `before`. |
| POST | `/api/history` | JSON `{save_token, title, settings?}`. Repeated saves keep the original item and title. Supplied settings update the image style. |
| GET | `/api/history/{id}` | A saved item with the report, category labels, URL, and optional settings. |
| PATCH | `/api/history/{id}` | JSON `{settings}`. Updates the saved image settings. |
| DELETE | `/api/history/{id}` | Removes the private history item with HTTP 204. |

Verification codes contain six digits, expire after 10 minutes, and can succeed once. Resend cooldown is one minute. PostgreSQL limits each verification code to five guesses and applies email, client network, and global delivery quotas. Tokens are stored as digests. Sessions expire after 30 days. Production cookies use HTTPS, HttpOnly, and SameSite Lax. Mutating browser requests must be same-origin. The hourly cleanup removes expired challenges, rate limits, sessions, and save tokens. Private account endpoints prevent shared caching.

Image settings use `mode`, `order`, `theme`, and optional `details` (`basic` or `extended`). Private history stores report statistics and display preferences. Existing public SVG links and original-source retention follow the analysis API's usual behavior when a private item is deleted.

## Published project pages

Account holders can create multiple Markdown project descriptions and optionally link to an external project. A description can be published before any version or report is added. The stable project path is `/showcase/p/{id}`. Owner endpoints use the account cookie. The public API exposes the author's chosen page text, version notes, and bounded report snapshots.

| Method | Path | Request and response |
| --- | --- | --- |
| GET, POST | `/api/showcases` | List owned pages or create a draft from JSON `{title, description, project_url}`. |
| GET, PATCH | `/api/showcases/{id}` | Read the page and versions or update selected fields, including the `published` boolean. |
| DELETE | `/api/showcases/{id}` | Delete an owned page and its version snapshots. |
| POST | `/api/showcases/{id}/versions` | JSON `{version, notes, history_id?, save_token?, settings?}`. Supply one source for a report version or omit both for release notes only. A repeated identical request returns the existing version. |
| GET | `/api/showcase/{id}` | A published page and its versions, newest first. |
| GET | `/api/showcase/{id}/card.svg` | A project summary card with revalidation. |
| GET | `/api/showcase/{id}/latest.svg` | Redirects to the newest attached report SVG. Returns HTTP 404 when no report is attached. |

Versions copy trusted, bounded report summaries and image settings. Reports attached to a version survive removal of the source history entry. The card, version images, and public page stop resolving after unpublishing or deletion. Deleting a page preserves independent private history items.

## Resource submissions and image normalization

`POST /api/v2/website-apply` accepts a name, URL, category, optional description, and explicit consent. `GET /api/v2/websites` returns only approved sites. `GET` and `POST /api/v2/website-review` use the existing Bearer admin token. Rejection requires notes; conditional status updates prevent duplicate publication. The additive `002_websites.sql` migration is compatible with application rollback.

Website icons are fetched only on authorized approval. The fetcher rejects private/reserved addresses, pins resolved addresses, checks redirect destinations, caps response bodies, and normalizes supported images to 32 × 32 PNG. Unavailable/unsupported icons do not block publication. The media volume persists cached icons.

Showcase cover images are normalized to 1200 × 900 PNG (4:3); avatars to 256 × 256 PNG (1:1). Browser uploads already contain the selected crop; other API clients receive a centered crop. Decoded dimensions and source byte limits are checked before conversion. Public showcase responses include all project links and their default flag.
