# Switchable Collaboration Roles (`roles.md`)

`codex-worker` lets users switch collaboration roles between **Antigravity (Gemini)** and **OpenAI Codex CLI** at any time — via one-click **Codex Monitor** controls, wrapper CLI commands, or an explicit chat instruction — without injecting always-on global rules.

## 1. Role Profiles & Symmetric Swap Pairs

| Profile | Antigravity (Host Coordinator) | Codex CLI (`run_codex.sh`) | Symmetric Swap (`⇄`) |
| :--- | :--- | :--- | :--- |
| **`standard`** *(default)* | Architecture, frontend/UI/visual polish, host/browser QA, diff gatekeeping | Backend/APIs, CLI/build scripts, UI-free pure logic, logic-level fixes, two-track read-only planning, read-only review | `↔ swapped` |
| **`swapped`** | Backend/APIs, pure logic, orchestration, diff gatekeeping, browser/live visual QA | Architecture proposals (read-only), **frontend/UI/visual design & implementation** (`--stage frontend`), read-only review | `↔ standard` |
| **`supervisor`** | Architecture/contracts, orchestration, diff auditing, host tests & live visual QA (zero production code by default) | **Full-stack implementation** (frontend + backend + tests, fresh session per milestone), two-track read-only planning, read-only review | `↔ codex-lead` |
| **`codex-lead`** | **Full-stack implementation** (frontend + backend + tests), host tests & live visual QA | **Tech lead / architect proposals** (read-only planning & contract design) + independent read-only review | `↔ supervisor` |

> **One-click swap symmetry**: Swapping pairs `standard ↔ swapped` and `supervisor ↔ codex-lead`. Swapping twice always returns to the original profile.

## 2. Non-Negotiable Invariants (All Profiles)

Switching roles changes **who writes which layer**, never safety or verification discipline:

1. **Host orchestration stays in Antigravity**: User communication, permission/approval gates, launching `run_codex.sh`, browser/desktop live visual inspection, and final integration always live in the Antigravity host.
2. **Two-track planning discipline stays intact**: Follow [plan.md §1](./plan.md#1-choose-the-planning-track) across all profiles — major architectural, schema, or cross-layer decisions stay strictly blind ([plan.md](./plan.md) Track A; under `swapped` and `codex-lead`, Codex's independent proposal carries extra weight as lead proposal, still verified against real source code by Antigravity before execution), trivial reversible edits skip planning, and remaining routine medium features default to Track B (Antigravity draft → open-ended read-only Codex review).
3. **Real visual & runtime QA stays mandatory — bounded self-check, zero heavy duplication**: Whenever Codex writes frontend/UI code (`swapped` or `supervisor`), Codex focuses on clean implementation plus static checks, targeted unit tests, and clean compilation; for genuine visual/layout work, Codex may do **1 bounded key-screen self-check pass** on the existing preview/dev server (`view_image` + at most 1 quick visual fix) without building heavyweight mock shells, running heavy iOS/desktop simulator full sweeps, or looping on micro-tweaks (skip screenshots for logic-only edits). Antigravity MUST still inspect the actual rendered output in a real browser/host/device preview before accepting delivery — never accept UI changes from diff text alone.
4. **Independent fresh-session sign-off stays mandatory**: Follow the L0–L3 matrix and two-speed sign-off cadence in [review.md](./review.md). Never self-review inside the same implementation `session_id`.
5. **Spend approvals & file isolation stay separate from roles**: Switching roles never silently approves unpreset high-spend tiers (`--effort ultra` or dedicated high-cost Frontier models). Concurrent edits still require `--worktree` or strictly disjoint file paths.

## 3. Discovery, Precedence & Mid-Run Freezing

- **Storage**: Roles are stored independently from model presets in `~/.local/state/codex-worker/roles.v1.tsv` (override via `CODEX_WORKER_ROLES_FILE`; set `off`/`none`/`0` or disable state tracking to avoid touching disk). Plain tab-separated text works identically in Node (Codex Monitor) and pure Bash 3.2 (skill-only installs without Node/Python/jq).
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
# Check effective role for the current repository
<skill_dir>/scripts/run_codex.sh --get-role --cwd /path/to/repo

# One-click symmetric swap (global default, or scoped to one project)
<skill_dir>/scripts/run_codex.sh --swap-role
<skill_dir>/scripts/run_codex.sh --swap-role --scope project --cwd /path/to/repo

# Set a specific profile explicitly
<skill_dir>/scripts/run_codex.sh --set-role swapped
<skill_dir>/scripts/run_codex.sh --set-role supervisor --scope project --cwd /path/to/repo

# Clear a project override so it inherits the global role again
<skill_dir>/scripts/run_codex.sh --clear-role --cwd /path/to/repo

# Single-run override without changing saved disk configuration
<skill_dir>/scripts/run_codex.sh --stage frontend --role swapped --cwd /path/to/repo --prompt "..."
```
