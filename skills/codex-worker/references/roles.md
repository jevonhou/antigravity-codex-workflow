# Switchable Collaboration Roles (`roles.md`)

`codex-worker` lets users switch collaboration roles between **Antigravity (Gemini)** and **OpenAI Codex CLI** at any time — via one-click **Codex Monitor** controls, wrapper CLI commands, or an explicit chat instruction — without injecting always-on global rules.

## 1. Role Profiles & Symmetric Swap Pairs

| Profile | Antigravity (Host Coordinator) | Codex CLI (`run_codex.sh`) | Symmetric Swap (`⇄`) |
| :--- | :--- | :--- | :--- |
| **`standard`** *(default)* | Architecture, frontend/UI/visual polish, host/browser QA, diff gatekeeping | Backend/APIs, CLI/build scripts, UI-free pure logic, logic-level fixes, two-track read-only planning, read-only review | `↔ swapped` |
| **`swapped`** | Backend/APIs, pure logic, orchestration, diff gatekeeping, browser/live visual QA | Architecture proposals (read-only), **frontend/UI/visual design & implementation** (`--stage frontend`), read-only review | `↔ standard` |
| **`supervisor`** *(saves AGY quota)* | Architecture/contracts, orchestration, diff auditing, host tests & live visual QA (zero production code by default) | **Full-stack implementation** (frontend + backend + tests, fresh session per milestone), two-track read-only planning, read-only review | `↔ codex-lead` |
| **`codex-lead`** *(saves Codex quota)* | **Full-stack implementation** (frontend + backend + tests), host tests & live visual QA | **Tech lead / architect proposals** (read-only planning & contract design) + independent read-only review | `↔ supervisor` |
| **`solo`** *(zero Codex / quota fallback)* | **Full-stack implementation**, host tests & live visual QA, plus fresh zero-context subagents for blind planning & dual-track review | **Standby (zero Codex calls)** — `run_codex.sh` mechanically refuses implicit `exec`/`resume`/`review`; still allows an on-demand one-off Codex review anytime via `--role <non-solo>` or `CODEX_WORKER_ROLE=<non-solo>` without changing disk config | `→ standard` *(one-way exit)* |

> **Swap symmetry & Solo exit**: Swapping is symmetric across the 4 dual-core profiles (`standard ↔ swapped`, `supervisor ↔ codex-lead`, where swapping twice always returns to the original profile). From **`solo`**, swapping (`⇄` / `--swap-role`) performs a one-way exit back to **`standard`** (when a project inherits global `solo`, project-scoped swap writes `standard` for that project; clearing the project override returns it to inheriting global `solo`).

### 1a. `solo` Execution Matrix (Zero Codex Calls)

When the resolved profile is **`solo`** (via Codex Monitor, `roles.v1.tsv`, `CODEX_WORKER_ROLE=solo`, or explicit chat instruction), Antigravity MUST NOT call `run_codex.sh` to invoke `codex` (management commands `--get-role`, `--set-role`, `--swap-role`, `--clear-role`, `--get-design-director`, `--help`, and standalone `--reset-review-round` remain available), while keeping engineering gates unchanged:

| Workflow Stage | `solo` Owner |
| :--- | :--- |
| Architecture, orchestration, build/tests, live visual QA | Antigravity |
| Track A (strict blind planning, max 1 critique) / Track B (draft plan review) | Fresh zero-context read-only subagent (`research`), strict input isolation (user goal + repo pointers only for Track A) with the same world-class architect framing as [plan.md](./plan.md) |
| Full-stack implementation & confirmed review fixes | Antigravity (optional parallel `self` subagents only for cleanly disjoint modules) |
| Independent code & structural review (non-L0, `SIGN-OFF` + `ARCHITECTURE`) | Fresh zero-context read-only subagent (`research`) using the same unfiltered Round 1 world-class engineer/architect framing as [review.md §3a](./review.md#3a-round-1-template-unfiltered-independent-audit); optional 2 parallel broad-angle `research` subagents on complex R1 (no off-limits bans); **host-enforced soft cap** (converge by R2–R3, stop and escalate to user if unresolved) |
| Explicit-only Visual Design Director critique ([review.md §3c](./review.md#3c-visual-design-director-critique-explicit-only-zero-code-edits)) | Fresh zero-context `self` subagent (strict zero code edits verified via `git status --short` + `git diff`) unless the user explicitly names Codex/Antigravity in that turn |
| Raster image generation | Host native `image-generator` (never Codex `imagegen`; for open exploration, generate distinct host concepts or ask for a one-off `--role standard` override) |

> **Enforcement & honesty boundary**: `run_codex.sh` follows the single precedence order below (`--role` > `CODEX_WORKER_ROLE` > project `roles.v1.tsv` > global `roles.v1.tsv` > `standard`) and mechanically blocks `exec`, `resume` (including resuming older non-`solo` sessions or cleared-history sessions when project-scoped `solo` rules exist, unless `--role <non-solo>`, non-`solo` `CODEX_WORKER_ROLE`, or a verified non-`solo` `--cwd` is provided), and `review` whenever the active policy resolves to `solo`. Subagent review round caps (`R2–R3` soft convergence limit, distinct from the `run_codex.sh` 2-round hard cap) and snapshot discipline under `solo` are **host-enforced** (not tracked by `run_codex.sh`'s `reviews.v1.tsv` state machine). If a fresh read-only subagent is unavailable, report clearly that independent review was not executed — never silently fall back to Codex or author self-review.

### 1b. Codex Quota Exhaustion / Rate-Limit Fallback

- **When Codex still has limited quota** and you want every token reserved for highest-leverage work, switch to **`codex-lead`**: Antigravity writes all production code and tests while Codex only handles read-only architecture proposals and independent sign-off.
- **When Codex hits quota or rate limits** (`run_codex.sh` prints `failure_reason: quota` and `fallback_hint`, and Codex Monitor surfaces a one-click **Switch to AGY Solo** banner):
  1. **Stop retrying blindly** — do not loop `run_codex.sh` against a depleted Codex quota pool.
  2. **Switch or fall back cleanly**: tell the user immediately and either switch to **`solo`** (`run_codex.sh --set-role solo` globally — or `run_codex.sh --set-role solo --scope project --cwd <repo>` when the repository has a project-scoped role override — or via Codex Monitor) or, for the current turn, complete blind planning / independent review via fresh zero-context read-only `research` subagents per §1a (never silently skip independent review or author self-review).
  3. **Optional final Codex review anytime**: staying in `solo` does not lock Codex out permanently — once quota resets (or before a major release/commit), the user can simply ask for a final Codex audit and Antigravity runs a single-turn `--role standard` (or `--role codex-lead`) read-only review without modifying persisted `solo` config on disk.

## 2. Non-Negotiable Invariants (All Profiles)

Switching roles changes **who writes which layer**, never safety or verification discipline:

1. **Host orchestration stays in Antigravity**: User communication, permission/approval gates, launching `run_codex.sh`, browser/desktop live visual inspection, and final integration always live in the Antigravity host.
2. **Two-track planning discipline stays intact**: Follow [plan.md §1](./plan.md#1-choose-the-planning-track) across all profiles — major architectural, schema, or cross-layer decisions stay strictly blind ([plan.md](./plan.md) Track A; under `swapped` and `codex-lead`, Codex's independent proposal carries extra weight as lead proposal, still verified against real source code by Antigravity before execution), trivial reversible edits skip planning, and remaining routine medium features default to Track B (Antigravity draft → open-ended read-only Codex review).
3. **Real visual & runtime QA stays mandatory — bounded self-check, zero heavy duplication**: Whenever Codex writes frontend/UI code (`swapped` or `supervisor`), Codex focuses on clean implementation plus static checks, targeted unit tests, and clean compilation; for genuine visual/layout work, Codex may do **1 bounded key-screen self-check pass** on the existing preview/dev server (`view_image` + at most 1 quick visual fix) without building heavyweight mock shells, running heavy iOS/desktop simulator full sweeps, or looping on micro-tweaks (skip screenshots for logic-only edits). Antigravity MUST still inspect the actual rendered output in a real browser/host/device preview before accepting delivery — never accept UI changes from diff text alone.
4. **Independent fresh-session sign-off stays mandatory (with cross-vendor R1 pairing on Codex-authored profiles)**: Follow the L0–L3 matrix and two-speed sign-off cadence in [review.md](./review.md). Never self-review inside the same implementation `session_id`. Under `supervisor` (all non-L0 formal R1) and `swapped` (whenever R1 covers Codex-authored code), Antigravity also launches **1 fresh zero-context read-only `research` subagent in parallel with Codex R1** ([review.md §2.5](./review.md#2-dispatch-rules)) so Codex-authored code still receives a true cross-vendor audit without adding serial post-`PASS` churn.
5. **Spend approvals & file isolation stay separate from roles**: Switching roles never silently approves unpreset high-spend tiers (`--effort ultra` or dedicated high-cost Frontier models). Concurrent edits still require `--worktree` or strictly disjoint file paths.

## 3. Discovery, Precedence & Mid-Run Freezing

- **Storage & upgrade compatibility**: Roles are stored independently from model presets in `~/.local/state/codex-worker/roles.v1.tsv` (override via `CODEX_WORKER_ROLES_FILE`; set `off`/`none`/`0` or disable state tracking to avoid touching disk). Plain tab-separated text works identically in Node (Codex Monitor) and pure Bash 3.2 (skill-only installs without Node/Python/jq). Keeping `version\t1` lets upgraded readers load all existing 4-profile files seamlessly; because older readers reject unknown profiles, upgrade Codex Monitor and `codex-worker` together (and clear `solo` entries before downgrading).
- **Default Design Director preference**: Stored globally in `~/.local/state/codex-worker/ui-prefs.json` (`designDirector`: `auto | codex | antigravity | subagent`, default `auto`), edited via Codex Monitor's Roles sheet and read via `run_codex.sh --get-design-director` only when the user explicitly requests a visual critique without naming a reviewer (never auto-triggers).
- **Resolution precedence** (highest to lowest):
  1. Explicit user instruction in the current turn / explicit `--role <profile>` CLI override (applies to that run/turn only; never overwrites disk unless the user asks to persist)
  2. `CODEX_WORKER_ROLE` environment variable
  3. Project entry in `roles.v1.tsv` (longest normalized directory prefix match, with Git worktree fallback to main repository root)
  4. Global entry in `roles.v1.tsv`
  5. Default: `standard`
- **Mandatory pre-dispatch check**: On skill activation and before delegating or starting any new implementation task, run:
  ```bash
  <skill_dir>/scripts/run_codex.sh --get-role --cwd "<project_dir>"
  ```
  This read-only query returns `profile`, `source`, `projectPath`, and `revision` in milliseconds without invoking `codex` or creating temp files. Even when the active profile assigns implementation to Antigravity (e.g., `codex-lead` or backend under `swapped`), check the active role first so you never dispatch against a stale assumption.
- **Deterministic fresh-thread trigger**: Because this plugin injects zero always-on global rules, normal natural-language prompts rely on Antigravity's skill routing. Users who want guaranteed activation of their persisted role in a brand-new thread can invoke `/codex-worker` explicitly or mention switching/checking roles.
- **Applies to next task; running tasks stay frozen**: `run_codex.sh` freezes the resolved `role` and `roleSource` into each run's state record at startup. Changing roles mid-flight never disrupts an active run. When resuming an existing task (`--mode resume`), `run_codex.sh` automatically restores the original session's latest frozen role from state (`roleSource: session:<id>`, taking precedence over `CODEX_WORKER_ROLE` and disk config) unless `--role <profile>` is explicitly passed (which leaves saved global/project role config untouched, while recording the overridden profile as that session's latest frozen role snapshot); if state tracking is disabled or no prior record exists for that session, it falls back to normal resolution and reports the effective `role: <profile> (<source>)`. To start new work under a switched role, open a fresh `--mode exec` session.

## 4. Wrapper CLI Role Commands (No `codex` Binary Required)

```bash
# Check effective role for the current repository (4-line contract unchanged)
<skill_dir>/scripts/run_codex.sh --get-role --cwd /path/to/repo

# Read the global default Design Director preference (explicit-only visual critiques)
<skill_dir>/scripts/run_codex.sh --get-design-director

# One-click symmetric swap (or one-way exit from solo -> standard)
<skill_dir>/scripts/run_codex.sh --swap-role
<skill_dir>/scripts/run_codex.sh --swap-role --scope project --cwd /path/to/repo

# Set a specific profile explicitly (standard | swapped | supervisor | codex-lead | solo)
<skill_dir>/scripts/run_codex.sh --set-role solo --scope project --cwd /path/to/repo

# Clear a project override so it inherits the global role again
<skill_dir>/scripts/run_codex.sh --clear-role --cwd /path/to/repo

# Single-run override without changing saved disk configuration
<skill_dir>/scripts/run_codex.sh --stage frontend --role swapped --cwd /path/to/repo --prompt "..."
```
