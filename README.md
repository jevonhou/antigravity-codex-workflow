<div align="center">

<img src="./assets/logo.svg" width="76" height="76" alt="antigravity-codex-workflow Pulse Logo" />

# antigravity-codex-workflow

**A focused Agent Skill & live SEP-1865 Monitor for Google Antigravity (Gemini) × OpenAI Codex CLI.**

<p>
  <strong>English</strong> &nbsp;·&nbsp; <a href="./README.zh-CN.md">简体中文</a>
</p>

<p>
  <sub>SEP-1865 MCP App &nbsp;·&nbsp; 5 Switchable Roles &nbsp;·&nbsp; Zero Runtime Deps &nbsp;·&nbsp; Zero Global Injection &nbsp;·&nbsp; MIT</sub>
</p>

<br />

<picture>
  <source media="(prefers-color-scheme: dark)" srcset="./assets/monitor-en-dark.png" />
  <source media="(prefers-color-scheme: light)" srcset="./assets/monitor-en-light.png" />
  <img alt="Codex Monitor — live SEP-1865 MCP App side pane with 3D Pulse hardware stage, one-click role switching, and live conversation-grouped runs" src="./assets/monitor-en-light.png" width="100%" />
</picture>

</div>

<br />

Using both Google Antigravity (Gemini) and OpenAI Codex CLI (especially `gpt-6.3-astra`, which is strong end-to-end across frontend, backend, architecture, and review) unlocks **cross-vendor dual-engine collaboration** — blind second opinions, one-click role switching across frontend, backend, or full-stack, and parallel throughput across two independent quota pools. Yet calling raw `codex exec` from Antigravity quickly runs into four familiar headaches:

1. **Noisy logs**: MCP and hook startup spam floods Antigravity's context window on every call.
2. **Draft anchoring**: Show a second model your draft plan first and it naturally patches inside your framing instead of reasoning from first principles — missing cleaner structural alternatives.
3. **Defensive bloat & bad delegation**: Left unchecked, Codex pads internal helpers with redundant null-checks and mock-heavy tests — or you waste more time prompting and reviewing a 20-line edit than just making it locally.
4. **Runaway reviews & quota surprises**: Code reviews either spiral into endless nitpick loops or silently burn your most expensive frontier model.

This repo is **not** a heavy multi-agent framework and injects **nothing** into global rules or Electron DOM/CDP. It ships as an official Antigravity plugin (with an optional SEP-1865 **Codex Monitor** side pane) and stays 100% compatible with standalone skill-only installs.

---

## Quick Start (10 Seconds, Pick Your Mode)

**Prerequisites**: [Google Antigravity](https://antigravity.google/) + a locally installed and signed-in [OpenAI Codex CLI](https://github.com/openai/codex) (`codex --version`; wrapper tested on macOS system `/bin/bash 3.2`, Linux GNU Bash 5+, and Codex CLI `0.172.x` exec/resume/review flag contracts). The optional **Codex Monitor** side pane requires Node.js `>=18.13` with **zero runtime `npm install`**.

Choose whichever fits your setup — both modes share the exact same workflow rules and `run_codex.sh`:

| Mode | What You Get | Extra Requirement | Best For |
| :--- | :--- | :--- | :--- |
| **Option A · Full Plugin (Recommended)** | `codex-worker` Skill + 100% compliant SEP-1865 **Codex Monitor** side pane (live conversation-grouped runs, per-project/stage model & effort presets, safe stop, EN/ZH toggle) | Node.js `>=18.13` | Antigravity 2.0 desktop users who want visual live tracking and one-click presets (zero CDP injection, zero client restart) |
| **Option B · Skill Only (Minimal)** | `codex-worker` Skill + `run_codex.sh` only (no MCP server) | None (pure Bash) | Minimalist setups, no-Node environments, or per-repo `.agents/skills/` team sharing |

**Option A — Full Plugin (Recommended)** — send this one sentence to **Antigravity**:

```text
Please install https://github.com/jevonhou/antigravity-codex-workflow as an Antigravity plugin: clone it to a clean local directory, run `bash tests/run_codex.test.sh && node --test tests/mcp_monitor.test.mjs` first to verify everything passes, then link the repository root into ~/.gemini/config/plugins/codex-worker (if a non-symlink directory already exists there, stop and ask me first; if an old ~/.gemini/config/skills/codex-worker symlink exists pointing to the same repo, remove the duplicate skill symlink).
```

> After installing, open **Codex Monitor** anytime from Antigravity's left sidebar (full-page) or the right side-pane `+` menu.

**Option B — Skill Only (Minimal, Zero Node)** — send this one sentence to **Antigravity**:

```text
Please install only the codex-worker skill from https://github.com/jevonhou/antigravity-codex-workflow: clone it to a clean local directory, run `bash tests/run_codex.test.sh` first to confirm the wrapper passes, then link skills/codex-worker into ~/.gemini/config/skills/codex-worker (if a non-symlink directory already exists there, stop and ask me first).
```

> **For AI agents installing from a bare repo URL** (when the user simply says "install this repo"):
> 1. In **Antigravity Desktop** with `node >= 18.13` available (and no user request for skill-only): default to **Option A (Full Plugin)** — run both self-tests, link the repo root to `~/.gemini/config/plugins/codex-worker`, and remove any legacy `~/.gemini/config/skills/codex-worker` symlink pointing to the same repo to prevent duplicate skill loading.
> 2. If `node >= 18.13` is unavailable, running in **Antigravity CLI** (no side-pane UI), or the user asks for skill-only: fall back to **Option B (Skill Only)** in `~/.gemini/config/skills/codex-worker`. For other Agent Skills–compatible clients, install `skills/codex-worker` into that client's skills directory.
> 3. Never overwrite an existing non-symlink directory at the target path — stop and ask the user first.

### How to Use It (You Don't Even Need to Mention "Codex")

No need to memorize terms like "anti-bloat guardrails" or "L2 audit", and no need to keep reminding Antigravity to call Codex or assign frontend vs backend. Once installed, just talk normally — Antigravity automatically decides when to involve Codex and when to handle small work locally (while staying cleanly composable with refactoring or UX skills like [`coding-to-craft`](https://github.com/jevonhou/coding-to-craft)):

- **Unsure about a new design**: *"I want to add offline sync, not sure on the best architecture yet — let's plan before coding."*
  *(Automatically runs a blind parallel Codex pass without showing Antigravity's draft, caps cross-critique at 1 round, and merges verified trade-offs for you.)*
- **Ask for a real feature**: *"Add subscription billing and invoice history to the app."*
  *(No need to manually split frontend/backend: work is routed automatically under your active role profile — Standard by default, or one-click swapped in Codex Monitor to have Codex lead frontend UI or full-stack milestones — with locked contracts and anti-bloat guardrails.)*
- **Conserve Antigravity quota / supervise a multi-milestone roadmap**: *"Save your quota and just act as tech lead — plan carefully where needed, supervise each step, and delegate the coding."*
  *(Switches to **Supervisor / Full-Delegation Mode** (`supervisor`): Antigravity writes zero production code by default, runs blind planning on complex milestones, scouts Milestone N+1 read-only while a fresh Codex session builds Milestone N, audits every diff, runs real host tests & visual QA, and enforces the two-speed fresh read-only sign-off cadence from `review.md` — gating core/cross-layer milestones before N+1 and signing off the exact non-L0 commit/push snapshot.)*
- **Conserve Codex quota — or keep shipping when Codex is out of quota**: *"Save Codex quota — you write the code and only use Codex for architecture and final review"* (`codex-lead`), or *"Codex is out of quota / rate-limited, go solo for now — we'll ask Codex to do a final check later"* (`solo`).
  *(Under **`codex-lead`**, Antigravity implements full-stack while reserving Codex strictly for high-leverage planning and read-only sign-off. Under **`solo`**, `run_codex.sh` mechanically blocks implicit Codex calls while fresh zero-context subagents handle blind planning and independent review — and whenever quota resets, you can still invoke a one-off Codex final review without leaving `solo`. If a run hits a Codex quota/429 error, `run_codex.sh` emits `failure_reason: quota` + fallback guidance and Codex Monitor offers a one-click **Switch to AGY Solo** banner.)*
- **Pre-commit sanity check**: *"Just finished a big batch of changes — check carefully for real bugs before we commit."*
  *(Automatically picks the right L0–L3 tier, enforces read-only review, verifies every finding against source code, and caps reviews at 2 rounds.)*
- **Need page illustrations or an independent creative showdown**: *"The landing page still needs a few hero illustrations"* or *"Let both Antigravity and Codex propose a cover/UI direction independently so I can compare."*
  *(Enforces cross-medium anti-anchoring: separates **Approved Execution** — shared contracts/briefs and batched Codex `imagegen` — from **Blind Exploration / Showdowns** — objective raw inputs only, isolated from rejected old templates/rules, with transparent side-by-side labeling.)*

<details>
<summary>Manual CLI installation (pick ONE option below)</summary>

**Option A — Full Plugin (Skill + Codex Monitor side pane, zero runtime npm deps):**

```bash
git clone https://github.com/jevonhou/antigravity-codex-workflow.git && cd antigravity-codex-workflow &&
bash tests/run_codex.test.sh && node --test tests/mcp_monitor.test.mjs && {
  mkdir -p ~/.gemini/config/plugins
  TARGET=~/.gemini/config/plugins/codex-worker
  if [ -e "$TARGET" ] && [ ! -L "$TARGET" ]; then
    echo "Existing directory found at $TARGET; back it up or remove it before linking." >&2
    exit 1
  fi
  rm -f "$TARGET"
  ln -s "$(pwd)" "$TARGET"
  # Clean up any legacy skill-only symlink pointing to this same repo to avoid duplicate loading
  OLD_SKILL=~/.gemini/config/skills/codex-worker
  if [ -L "$OLD_SKILL" ] && [ "$(readlink "$OLD_SKILL")" = "$(pwd)/skills/codex-worker" ]; then
    rm -f "$OLD_SKILL"
  fi
}
```

**Option B — Global Skill Only (pure Bash, no MCP monitor):**

```bash
git clone https://github.com/jevonhou/antigravity-codex-workflow.git && cd antigravity-codex-workflow &&
bash tests/run_codex.test.sh && {
  mkdir -p ~/.gemini/config/skills
  TARGET=~/.gemini/config/skills/codex-worker
  if [ -e "$TARGET" ] && [ ! -L "$TARGET" ]; then
    echo "Existing directory found at $TARGET; back it up or remove it before linking." >&2
    exit 1
  fi
  rm -f "$TARGET"
  ln -s "$(pwd)/skills/codex-worker" "$TARGET"
}
```

**Option C — Project-local Skill Only (shared inside one repository):**

```bash
TARGET=/path/to/your-repo/.agents/skills/codex-worker
if [ -e "$TARGET" ]; then
  echo "Target already exists at $TARGET; inspect or back it up first." >&2
  exit 1
fi
mkdir -p "$(dirname "$TARGET")" && cp -R skills/codex-worker "$TARGET"
```

Once installed as a plugin, open **Codex Monitor** anytime from Antigravity's left sidebar (full-page) or the right side-pane `+` menu (100% compliant SEP-1865 MCP App — no CDP injection, no client restarts, and never reads Google/Codex account credentials or Keychain items). You can view live runs grouped by conversation/project, **switch across 5 collaboration roles** (`standard ↔ swapped`, `supervisor ↔ codex-lead`, and Codex-free `solo → standard`, globally or per project), choose a **manual-only default Design Director preference** (`auto` / `codex` / `antigravity` / `subagent`), stop active runs safely with confirmation, switch EN/ZH UI locale, and configure global or per-project model & effort presets per stage (`plan` / `frontend` / `backend` / `review` / `trim` / `imagegen`). Set `CODEX_WORKER_STATE_DIR=off` if you prefer to disable local run-state files.

</details>

---

## Codex Monitor (SEP-1865 Native Side Pane)

Open **Codex Monitor** anytime from Antigravity's left sidebar or right auxiliary pane (`+`) to watch live runs at **zero token cost**, swap roles in one click, and configure model & effort presets without touching config files:

<p align="center">
  <picture>
    <source media="(prefers-color-scheme: dark)" srcset="./assets/monitor-features-en-dark.png" />
    <source media="(prefers-color-scheme: light)" srcset="./assets/monitor-features-en-light.png" />
    <img alt="Codex Monitor feature showcase — per-stage model & effort presets on the left, live run inspector with GFM Markdown reports on the right" src="./assets/monitor-features-en-light.png" width="100%" />
  </picture>
</p>

- **Per-Stage Model & Effort Presets**: Tune `plan`, `frontend`, `backend`, `review`, `trim`, and `imagegen` independently (globally or per project) with tactile effort sliders and one-click stage reset.
- **One-Click Role Switching (`⇄`) & Manual Design Director Preference**: Switch globally or per project across 5 profiles (`standard ↔ swapped`, `supervisor ↔ codex-lead`, and zero-Codex `solo → standard` in `roles.v1.tsv`), plus set a global manual-only default Design Director (`auto` / `codex` / `antigravity` / `subagent` in `ui-prefs.json`).
- **Structured Run Inspector**: Browse live commands, touched files, GFM Markdown reports (with clickable local file links and 1-click copy), and bounded raw log tails.
- **Offline & Zero-Injection**: Single-file offline bundle (`~1.0 MiB`), zero external CDNs, zero runtime `npm` deps, light/dark + EN/ZH auto-sync, and never reads account credentials or Keychain.

---

## Architecture & The 6 Guardrails

<p align="center">
  <picture>
    <source media="(prefers-color-scheme: dark)" srcset="./assets/hero-en-dark.svg" />
    <source media="(prefers-color-scheme: light)" srcset="./assets/hero-en-light.svg" />
    <img alt="antigravity-codex-workflow architecture blueprint — Google Antigravity orchestrator, run_codex.sh + Codex Monitor conduit, and OpenAI Codex CLI execution & audit engine" src="./assets/hero-en-light.svg" width="100%" />
  </picture>
</p>

| # | Mechanism | What Headache It Eliminates | Reference |
| :-: | :--- | :--- | :--- |
| **01** | **Zero-Noise Wrapper (`run_codex.sh`)** | Mechanically strips MCP/hook spam, prints only `-o` output, validates strict UUID on `resume`, wraps execution in `main "$@"` (immune to mid-run script updates), blocks nested re-entry (`CODEX_WORKER_ACTIVE=1`), detects Codex quota/rate-limit failures (`failure_reason: quota` + `fallback_hint`), supports `--worktree`, and terminates the entire child process group (`TERM` → bounded `KILL`) before snapshotting dirty files. | [`run_codex.sh`](./skills/codex-worker/scripts/run_codex.sh) |
| **02** | **Two-Track Planning (Blind + Draft Review)** | Uses strict **blind planning** (raw user goal + repo pointers only, zero draft or artificial constraints, max 1 critique round) for major/irreversible architecture, and lightweight **natural draft review** (Antigravity draft → open-ended read-only Codex review) for routine medium features. | [`plan.md`](./skills/codex-worker/references/plan.md) |
| **03** | **One-Click Switchable Roles (`roles.md`)** | Switch roles anytime via Codex Monitor (`⇄`) or `run_codex.sh --swap-role` across 5 profiles: `standard` (AGY FE × Codex BE), `swapped` (Codex FE/UI × AGY BE), `supervisor` (Codex full-stack × AGY QA, saves AGY quota), `codex-lead` (AGY full-stack × Codex architect/review, saves Codex quota), and `solo` (AGY full-stack + fresh subagent planning/review with `run_codex.sh` mechanical zero-Codex guard for quota fallback, while still allowing on-demand one-off Codex final reviews via `--role`) — stored in `roles.v1.tsv` (pure Bash 3.2 + Node). | [`roles.md`](./skills/codex-worker/references/roles.md) |
| **04** | **Anti-Over-Defense & Test Budget** | Enforces single-boundary validation, zero speculative abstractions, and proportional high-signal tests (`smoke-only` vs `high-signal`), backed by mandatory `git diff --stat` checks and `resume` trim passes. | [`backend.md`](./skills/codex-worker/references/backend.md) |
| **05** | **L0–L3 Review + Two-Speed Sign-Off** | Applies the `review.md` §1 L0 skip matrix, keeps multi-turn local UI/presentation polish fast with one consolidated closeout review while immediately gating all other non-L0 edits, sends **unfiltered** second-brain Round 1 prompts (objective scope/goal only — zero steering checklists or off-limits bans), pairs Codex R1 with **1 parallel zero-context read-only `research` subagent** on Codex-authored profiles (`supervisor` + Codex-authored `swapped` diffs; optional for all-Codex `standard` high-risk diffs) to prevent same-vendor blind spots without serial post-`PASS` churn, filters unrealistic edge cases via post-review adjudication rather than pre-censorship, scales effort to risk (`L1/R2 high`, `L2 R1 xhigh`, high-risk `L2 max`, approval-gated `L3`), and binds a fresh read-only `SIGN-OFF: PASS` + `ARCHITECTURE: PASS` sign-off to the exact commit snapshot or push range (mechanically capped at 2 Codex rounds, with a bounded fresh zero-context read-only `research` subagent closeout — up to 2 passes — for confirmed localized R2 fixes so autonomous batches never ship unreviewed fixes or stall unnecessarily). | [`review.md`](./skills/codex-worker/references/review.md) |
| **06** | **Two-Mode `imagegen` + Cross-Medium Anti-Anchoring** | Enforces **Core Rule 8** across architecture, UI, and raster assets: separates **Approved Execution** (Mode A batched `imagegen` with a locked shared brief) from **Blind Exploration / Showdowns** (Mode B two-way blind parallel execution, objective inputs only, `--cwd <project> --isolated-dir <tmp>` isolation preserving project roles/presets/Monitor grouping, and honest comparison labeling). | [`imagegen.md`](./skills/codex-worker/references/imagegen.md) |

---

## Model Tiers & Quota Discipline

Standard skill calls pass `--effort` explicitly (when omitted, Codex inherits CLI config / model defaults). Default CLI examples omit `--model` to inherit `$CODEX_WORKER_MODEL` or `~/.codex/config.toml` — note that `run_codex.sh` does not block a separate high-cost Frontier model if your local config defaults to one, so set `CODEX_WORKER_MODEL` (or pass `--model <workhorse>`) when you want routine calls pinned to a Workhorse tier:

> **Enforcement boundary**: `run_codex.sh` mechanically enforces argument/UUID validation, explicit `-s read-only` in `review` (plus a `read-only` default for `--mode exec --stage plan|review` even when `CODEX_WORKER_SANDBOX` is set, and never elevating `--mode resume` without explicit `--sandbox`), `review_model` override when `--model` is passed, milestone-scoped 2-round review caps & `SIGN-OFF:`/`ARCHITECTURE:` verdict parsing, `solo` execution blocking, output collision safety, nested re-entry blocking, and process-group cleanup on cancel. Model tier approval, exact commit/push snapshot binding, cross-vendor parallel R1 subagent audits (`supervisor` / Codex-authored `swapped`), post-cap fresh subagent convergence closeouts, `solo` subagent soft caps, file ownership isolation, and diff/image verification are workflow rules enforced by the Antigravity coordinator.

| Tier | Recommended Model | `--effort` | Typical Use & Policy |
| :--- | :--- | :--- | :--- |
| **Fast / Trim / Targeted Fix** | Workhorse (e.g. `gpt-6.3-astra`) | `medium` | Targeted fixes (`<=3` files / checklist), `resume` diff-trimming, Mode A batched `imagegen`, tiny R2 re-checks |
| **Routine / Draft Plan / Showdown / L1 / R2** | Workhorse (e.g. `gpt-6.3-astra`) | `high` | Default balanced tier: routine small/medium frontend & backend features, routine medium draft plan review, Mode B blind image showdown, L1 routine review, Round 2 convergence re-check |
| **Deep / Blind Plan / L2 R1** | Workhorse (e.g. `gpt-6.3-astra`) | `xhigh` | Blind architecture planning & 1-round critique, complex architecture / cross-layer concurrency / large modules, L2 cross-module R1 closeout |
| **High-Risk Plan / L2** | Workhorse (e.g. `gpt-6.3-astra`) | `max` | Irreversible migrations/auth/sync planning, hardest race/algorithm fixes, high-risk auth/billing/release audits |
| **Final Gate / L3** | Workhorse + `ultra`, or Frontier + `max` | `ultra` / `max` | High-stakes release audit or unsolved RCA — **explicit user approval required (or pre-approved via explicit Monitor preset), never auto-triggered** |

> **Pairing with Antigravity's native `Orchestrator` mode**: This workflow complements Antigravity's built-in **Orchestrator** (top-tier Orchestrator model + fast/cheap Executor model) with zero conflict:
> - **Orchestrator model** (`high` is usually plenty when paired with Codex) owns planning, contracts, diff review, and visual UI judgment.
> - **Executor model** handles fast codebase searches, builds, host tests, and running `run_codex.sh` (plus UI/CSS edits under Standard Split).
> - **Local Codex CLI** provides a true cross-vendor second brain for two-track read-only planning, scoped implementation across backend/logic, frontend/UI (`swapped`), or full-stack milestones (**Supervisor Mode**), and independent pre-commit sign-off on non-L0 changes — drawing from your separate Codex quota pool in parallel with Antigravity.
> - **Keep context lean to protect quota**: Once Codex is running in the background (and any read-only lookahead is done), let Antigravity wait passively for completion instead of polling status in chat (watch live progress at **zero token cost** in optional **Codex Monitor**, or rely on the host's completion notification in skill-only installs), and `/compact` or start a fresh thread between major milestones so 200K+ contexts don't multiply every turn.
> - Want **Supervisor Mode** on by default for a repository without repeating yourself? Add one line (e.g., *"Default to `codex-worker` Supervisor Mode"*) to that project's `AGENTS.md` or your personal rules.

---

## Standalone Wrapper CLI Usage

You can also invoke `run_codex.sh` directly from your terminal or scripts (omit `--model` to inherit `$CODEX_WORKER_MODEL` or `~/.codex/config.toml`; pass `--model <name>` only when intentionally overriding for a model enabled on your account):

```bash
# Check or one-click swap collaboration roles (pure Bash, never launches codex)
skills/codex-worker/scripts/run_codex.sh --get-role --cwd /path/to/repo
skills/codex-worker/scripts/run_codex.sh --swap-role
skills/codex-worker/scripts/run_codex.sh --set-role swapped --scope project --cwd /path/to/repo

# Blind read-only architectural pass (default xhigh; escalate to max for irreversible core migrations/auth/sync)
skills/codex-worker/scripts/run_codex.sh \
  --mode exec \
  --sandbox read-only \
  --effort xhigh \
  --cwd /path/to/repo \
  --prompt "Perform a read-only architecture and failure-mode analysis..."

# Isolated backend implementation in a managed Git worktree (high default; xhigh for complex/large modules)
skills/codex-worker/scripts/run_codex.sh \
  --mode exec \
  --sandbox workspace-write \
  --worktree \
  --effort high \
  --cwd /path/to/repo \
  --prompt "Implement backend/ under the agreed contract..."

# Built-in scoped read-only L2 review (uncommitted, --base main, or --commit <sha>; no --prompt)
skills/codex-worker/scripts/run_codex.sh \
  --mode review \
  --effort xhigh \
  --cwd /path/to/repo \
  --review-flag --uncommitted

# Unfiltered Round 1 read-only L2 sign-off (objective scope + goal, milestone-tracked 2-round cap; omit --effort if preset)
skills/codex-worker/scripts/run_codex.sh \
  --mode exec \
  --stage review \
  --sandbox read-only \
  --milestone M1 \
  --review-round 1 \
  --effort xhigh \
  --cwd /path/to/repo \
  --prompt "Perform an unfiltered READ-ONLY Round 1 independent review of uncommitted changes (see review.md Template 3a)."

# Resume a previous session (--session is required; for normal/worktree runs pass the exact `cwd:` printed in Round 1.
# If Round 1 used --worktree, pass that worktree path — never the main repo path — so older and newer Codex CLIs stay isolated.
# If Round 1 used --isolated-dir, OMIT --cwd instead of passing the temporary `cwd:` so run_codex.sh restores projectPath and project solo guards.)
skills/codex-worker/scripts/run_codex.sh \
  --mode resume \
  --session "<session_id>" \
  --cwd "<cwd_from_round_1>" \
  --effort medium \
  --prompt "Keep the core fix, remove redundant internal null-checks."
```

Optional environment defaults (CLI flags always take precedence):

```bash
export CODEX_WORKER_MODEL="gpt-6.3-astra"
export CODEX_WORKER_EFFORT="high"
# Optional default sandbox for non-read-only `exec` stages (default: workspace-write;
# set danger-full-access when workflows need GPU/Blender, browser QA, or network —
# `--mode review`, `--stage plan|review`, and `--mode resume` stay safely protected):
# export CODEX_WORKER_SANDBOX="danger-full-access"
```

---

## Repository Structure

```text
antigravity-codex-workflow/
├── plugin.json                        # Official Antigravity plugin manifest
├── mcp_config.json                    # Registers zero-dep SEP-1865 Codex Monitor MCP App
├── assets/
│   ├── logo.svg
│   ├── hero-en-light.svg / hero-en-dark.svg
│   ├── hero-zh-light.svg / hero-zh-dark.svg
│   ├── monitor-en-light.png / monitor-en-dark.png
│   ├── monitor-zh-light.png / monitor-zh-dark.png
│   ├── monitor-features-en-light.png / monitor-features-en-dark.png
│   ├── monitor-features-zh-light.png / monitor-features-zh-dark.png
│   └── social-preview.png
├── mcp/
│   ├── server.mjs                     # Zero-runtime-dep MCP stdio server (SEP-1865)
│   ├── store.mjs                      # Local run-state & liveness store
│   ├── log-parser.mjs                 # Bounded real-time Codex CLI log parser
│   ├── app.html                       # Self-contained monitor UI bundle (~1.0 MiB, < 10 MiB)
│   └── ui/                            # Source (`app.mjs`, `role-prefs.{mjs,css}`), 3D WebP assets & esbuild script
├── skills/
│   └── codex-worker/
│       ├── SKILL.md
│       ├── references/
│       │   ├── roles.md
│       │   ├── plan.md
│       │   ├── backend.md
│       │   ├── review.md
│       │   └── imagegen.md
│       └── scripts/
│           ├── run_codex.sh
│           ├── role_policy.sh
│           ├── review_state.sh
│           ├── run_state.sh
│           └── worker_prefs.sh
├── tests/
│   ├── run_codex.test.sh
│   ├── run_codex_review.test.sh
│   └── mcp_monitor.test.mjs
├── README.md
├── README.zh-CN.md
└── LICENSE
```

## License & Disclaimer

Released under the [MIT License](./LICENSE).

*Disclaimer: This is an independent community open-source workflow skill and is not affiliated with, endorsed by, or sponsored by Google (Antigravity / Gemini) or OpenAI (Codex). All product names and trademarks belong to their respective owners.*
