---
name: codex-worker
description: >-
  Pair Antigravity with local Codex CLI (`codex exec`) via 5 switchable roles (`standard`, `swapped`,
  `supervisor`, `codex-lead`, `solo`), two-track planning, and L0-L3 sign-off. Trigger on:
  (1) role swap / Codex UI ("换角色", "swap roles") -> `roles.md`;
  (2) planning & blind showdowns ("方案拿不准", "各自出/比稿", "推翻重来") -> `plan.md` & Core Rule 8;
  (3) coding ("加上会员订阅", "add billing") -> role-aware dispatch + anti-bloat;
  (4) quota / solo & supervision ("省点额度", "just supervise" -> `supervisor`; "省小柯额度", "save Codex quota" -> `codex-lead`; "小柯没额度了", "Codex 限流了", "Codex out of quota", "go solo" -> `solo`);
  (5) review ("提交前查查") -> L0-L3 sign-off (cap 2) + explicit Design Director ("让小柯审下视觉", "你当设计总监", "派干净子代理审视觉") -> `review.md §3c`;
  (6) images ("配图", "封面", "hero illustrations") -> `imagegen.md` (Shared Brief vs. Blind Showdown).
---

# Codex Worker (Antigravity × Codex CLI)

Coordinate **Antigravity (Gemini)** and **OpenAI Codex CLI** with explicit role ownership, a zero-noise wrapper script, anti-bloat guardrails, and strict diff gatekeeping — with zero always-on rules or daemon injection.

> **Composable & non-intrusive by design**: This skill runs on the **Antigravity coordinator** side only (`run_codex.sh` mechanically blocks nested re-entry via `CODEX_WORKER_ACTIVE=1`). It respects the user's existing local rules, budgets, and workflows, and never hijacks refactoring, UX polish, or preflight skills (such as `craft-architecture` or `craft-ux-motion`). If another active workflow already schedules an equivalent independent planning or review pass, reuse that pass instead of running a duplicate Codex turn.

> **Wrapper path convention**: Invoke `scripts/run_codex.sh` relative to this skill's installed directory (typically `~/.gemini/config/plugins/codex-worker/skills/codex-worker/scripts/run_codex.sh` for plugin installs, `~/.gemini/config/skills/codex-worker/scripts/run_codex.sh` for global skill-only installs, or `.agents/skills/codex-worker/scripts/run_codex.sh` for project-local installs).

## Switchable Role Profiles (Default: `standard`)

Collaboration ownership is dynamically switchable at any time via **Codex Monitor** (one-click `⇄` swap or 5-profile selector), `run_codex.sh --swap-role` / `--set-role`, or an explicit chat instruction — see [roles.md](./references/roles.md) for the complete matrix and invariants:

| Profile | Antigravity (Host Coordinator) | Codex CLI (`run_codex.sh`) | One-Click Swap |
| :--- | :--- | :--- | :--- |
| **`standard`** *(default)* | Architecture, frontend/UI/visuals, host/browser QA, diff gatekeeping | Backend/APIs, CLI/build scripts, UI-free pure logic, logic fixes, two-track read-only planning, read-only review | `↔ swapped` |
| **`swapped`** | Backend/APIs, pure logic, orchestration, diff gatekeeping, live visual QA | Architecture proposals (read-only), **frontend/UI/visual design & implementation** (`--stage frontend`), read-only review | `↔ standard` |
| **`supervisor`** *(saves AGY quota)* | Architecture/contracts, orchestration, diff auditing, host/visual QA (zero production code by default) | **Full-stack implementation** (fresh session per milestone; [backend.md §4](./references/backend.md#4-supervisor-mode-quota-saving-full-delegation)), two-track read-only planning, read-only review | `↔ codex-lead` |
| **`codex-lead`** *(saves Codex quota)* | **Full-stack implementation** (frontend + backend + tests), host/visual QA | **Tech lead / architect proposals** (read-only planning & contracts) + independent read-only review | `↔ supervisor` |
| **`solo`** *(zero Codex / quota fallback)* | **Full-stack implementation**, host/visual QA, fresh zero-context subagents for blind planning & review | **Standby (zero Codex calls)** — mechanically blocked by `run_codex.sh`; still supports one-off final Codex review anytime via `--role <non-solo>` or `CODEX_WORKER_ROLE=<non-solo>` | `→ standard` |

> **Always preserved across all profiles**: Antigravity host orchestration & permissions, two-track read-only planning ([plan.md](./references/plan.md)), real host/visual QA on rendered UI, independent fresh-session two-speed sign-off ([review.md §4](./references/review.md#4-post-review-closed-loop-mandatory)), spend-tier approvals, and two-mode raster image workflow ([imagegen.md](./references/imagegen.md)). Under **`solo`**, see [roles.md §1a](./references/roles.md#1a-solo-execution-matrix-zero-codex-calls) for the Codex-free subagent execution matrix.

## Core Rules

0. **Resolve the active role first (zero-cost read-only check).** On skill activation and before deciding who writes frontend or backend for a new task, run `<skill_dir>/scripts/run_codex.sh --get-role --cwd "<project_dir>"` (exits immediately in pure Bash without invoking `codex`). Honor the resolved profile (`standard`, `swapped`, `supervisor`, `codex-lead`, or `solo`) unless the user explicitly overrides it in the current turn — under **`solo`**, do not invoke Codex (follow [roles.md §1a](./references/roles.md#1a-solo-execution-matrix-zero-codex-calls)). Role changes apply to the **next** task; active runs and `--mode resume` continuations keep their frozen startup role (except `solo`, which blocks implicit `resume` — including cleared-history sessions when project-scoped `solo` rules exist — unless `--role <non-solo>`, non-`solo` `CODEX_WORKER_ROLE`, or a verified non-`solo` `--cwd` is provided). (In a fresh thread with zero always-on global rules, `/codex-worker` is the deterministic entry point.)
1. **Always run through [run_codex.sh](./scripts/run_codex.sh).** The wrapper mechanically enforces `--color never`, isolates noisy MCP/hook logs out of Antigravity's context, prints only the clean `-o` final report, extracts `session_id` and `tokens_used` (requiring strict UUID format on `resume`), freezes the active `role` snapshot into run state, parses the entire script into memory (`main "$@"`) so in-place updates during long runs never truncate execution, blocks nested `run_codex.sh` re-entry (`CODEX_WORKER_ACTIVE=1`), and cancels Codex's entire dedicated process group (with bounded `TERM` → `KILL` escalation) before emitting an interrupted recovery snapshot.
2. **Never blindly accept Codex output.** Always run post-task gatekeeping (`git status --short`, `git diff --stat`, key file/image inspection, real tests/checks — plus real browser/host visual QA whenever Codex edits frontend/UI under `swapped` or `supervisor`) before integrating. For read-only reviews, verify every finding against actual source code first and only edit files when the user has authorized fixing.
3. **Prevent over-defensiveness, architectural rot, and test bloat at the gate.** Include the anti-bloat, module-boundary, and Delete-First stop-line guardrails from [backend.md](./references/backend.md) in every implementation prompt (frontend or backend). Before advancing across multi-stage milestones or `/swarm` waves (under **any** role, including `codex-lead`), pass the **Milestone Closeout Gate** below. If Codex still adds redundant internal null-checks or mock-heavy tests, trim directly when Antigravity is authorized to edit or delegate trimming to Codex per [backend.md §3](./references/backend.md#3-post-task-gatekeeping-mandatory) (in `supervisor` mode, always delegate trimming to Codex unless the user approves direct edits).
4. **Isolate concurrent edits (caller-enforced).** `run_codex.sh` prevents nested worker re-entry, while parallel edit isolation is owned by the coordinator: whenever Antigravity and Codex edit the same repository concurrently, pass `--worktree` (exec mode) or enforce strict disjoint file ownership (e.g., frontend vs backend/scripts under `standard` or `swapped`). For planning or formal code review, stay strictly read-only (`--sandbox read-only` or `--mode review`); the sole zero-code-edit exception is explicit-only live visual critique ([review.md §3c](./references/review.md#3c-visual-design-director-critique-explicit-only-zero-code-edits) Mode A), which permits `--mode exec --stage review --sandbox danger-full-access` for live browsing only, verified unchanged via `git status --short` and `git diff` before/after.
5. **Respect user quota, plan availability, and spend limits (agent-enforced).** Always pass `--stage <plan|frontend|backend|review|trim|imagegen>` so `run_codex.sh` can apply the user's local `~/.local/state/codex-worker/presets.json` (global or per-project model/effort overrides managed in the **Codex Monitor** side pane). Preset resolution is **per field**: omit `--model` when a preset covers `model` for the target project/stage (treating an explicitly configured high-spend tier such as `--effort ultra` or a dedicated Frontier model like `gpt-6.2-astra` as pre-approved), omit `--effort` when a preset covers `effort`, and **briefly mention the active preset source and field(s) in your normal progress update** (e.g. "using your global/project preset `gpt-6.3-astra · ultra`") so forgotten presets never spend quota silently even if the user no longer opens the side pane. For any field not covered by a preset, pass `--effort` explicitly and confirm the effective model (passing an explicit Workhorse `--model` if `~/.codex/config.toml` defaults to an unpreset high-cost Frontier model). **Never auto-invoke an unpreset high-spend L3 tier (`--effort ultra` or a dedicated high-cost Frontier model) without explicit user approval or explicit user request** (note: `run_codex.sh` intentionally caps `--effort` at `low|medium|high|xhigh|max|ultra` and does not expose Codex's multi-hour `persistent` mode). Batch raster image requests into a single run. Once a Codex run is dispatched in the background, **do not poll status or tail logs on short intervals just to report progress** (each extra status turn repays the entire conversation context). Continue productive non-conflicting work (such as parallel blind planning or read-only lookahead) if needed, then wait passively for the completion/failure notification (the user can watch live progress at zero token cost in **Codex Monitor** when installed, or rely on the host's completion notification in skill-only installs); recover immediately on interrupted/failed exits and inspect logs only if a run genuinely stalls past a generous timeout (e.g., 5–10 min). **Quota / rate-limit fallback**: if `run_codex.sh` exits with `failure_reason: quota` (or clear usage-limit / HTTP 429 errors), **do not retry blindly** — report it immediately, suggest switching to **`solo`** (`--set-role solo` or Codex Monitor) so work continues cleanly with fresh zero-context read-only subagents per [roles.md §1a–1b](./references/roles.md#1b-codex-quota-exhaustion--rate-limit-fallback), and offer an optional one-off Codex final review (`--role standard` or `--role codex-lead`, leaving `solo` on disk) once quota resets.
6. **Auto-run fresh Codex read-only sign-off at the right cadence (fast UI iteration vs. immediate non-L0 gate).** Only **multi-turn iterative** UI/style/copy polish (meeting the [review.md §1](./references/review.md#1-tiered-review-matrix-l0l3) L0 definition) or strictly local frontend presentation/interaction tweaks — with zero impact on frontend business rules/pricing/domain state transitions, backend/API, persistence, concurrency/revision consistency, auth/permissions, cross-layer contracts, or build/release/migration scripts — may defer Codex sign-off across turns: report back immediately after local verification (affected tests/build + live visual QA) noting sign-off is deferred, then run **one** consolidated fresh read-only sign-off before phase closeout or proposing `git commit`/`git push` (batches that remain strictly within [review.md §1](./references/review.md#1-tiered-review-matrix-l0l3)'s L0 definition keep the L0 exemption). **All other non-L0 changes** (including frontend business rules/domain state transitions, backend/API, persistence, concurrency/revision consistency, auth/permissions, cross-layer contracts, build/release/migration scripts, and standalone single-turn non-L0 edits — even if fixed mid-UI polish) require an **immediate** fresh read-only Codex sign-off right after local verification. Formal sign-off uses `--mode exec --stage review --sandbox read-only --milestone <id> --review-round <1|2>` (never self-review inside the implementation `session_id`), requires BOTH `SIGN-OFF: PASS` and `ARCHITECTURE: PASS` bound to the exact commit snapshot or `upstream..HEAD` range, and is **mechanically capped at 2 rounds** (R1 unfiltered independent review; R2 dedicated convergence template; Round 3 refused by `run_codex.sh`; if R2 surfaces confirmed localized defects that are fixed and verified, hand off once to a fresh zero-context read-only `research` subagent for up to 2 convergence passes per [review.md §4.4](./references/review.md#4-post-review-closed-loop-mandatory) so autonomous workflows close cleanly instead of shipping unreviewed fixes or stalling). Under **`supervisor`** (all non-L0 formal R1) and **`swapped`** (when R1 covers Codex-authored code), also launch **1 fresh zero-context read-only `research` subagent** **in parallel with Codex R1** using the same unfiltered Template 3a ([review.md §2.5](./references/review.md#2-dispatch-rules)) to preserve cross-vendor coverage without serial post-`PASS` churn.
7. **Match the user's natural language for Codex Monitor readability.** Always pass a concise, human-readable `--label` in the **user's active conversation language** (avoid cryptic English engineering shorthand when conversing in another language), write the task brief/prompt in that same natural language, and explicitly instruct Codex to write its final report, plan, or review findings in that same natural language (keeping code identifiers, file paths, CLI commands, raw errors, and machine-readable `SIGN-OFF:` / `ARCHITECTURE:` verdict lines verbatim). Exception: built-in `--mode review --review-flag <flag>` forbids `--prompt` (Codex CLI restriction), so still pass a natural-language `--label` there, or use `--mode exec --stage review --sandbox read-only` whenever you want to enforce output language and structured verdict lines.
8. **Preserve a True Unfiltered Second Brain (Cross-Medium Anti-Anchoring: Planning, Showdowns & Audits).** Before dispatching any task across **any** medium (architecture, UI/frontend, raster images/covers, copy, or independent code/visual audits), first separate **Approved Execution** (direction settled — lock shared contracts/specs/visual briefs for consistency) from **Independent Second-Brain Work** (blind planning, open exploration/showdowns, fresh rethinks, and independent audits). For all independent second-brain work: (a) **two-way blinding, zero steering & world-class expert bar** — pass **only** clean objective context (verbatim user feedback, real code/product/screenshot facts, target diff scope, and hard constraints — never the coordinator's draft, composition, palette, prompt, rationalizations, or for **Round 1 audits** any prescriptive "focus only on X" checklists or "do not review Y" bans; pair zero solution steering with the high-bar world-class expert persona & portfolio/signature test in `plan.md` / `imagegen.md` / `review.md` for **both Codex and fresh subagents**; Round 2 converges on verified Round 1 fixes/regressions, and explicit-only `review.md §3c` visual critique keeps its craft benchmark/output shape without restricting what flaws may be surfaced), AND in blind planning/showdowns Antigravity must lock or generate its own version **before inspecting Codex's output (or in parallel)**; (b) **history anti-anchoring** — ONLY when the user explicitly rejects an existing design/template/architecture, isolate Codex from superseded artifacts and stale `AGENTS.md`/`DESIGN.md` rules: use `--cwd <project_dir> --isolated-dir "$ISO_DIR"` for raster asset showdowns (reducing auto-discovery while preserving project roles/presets/Monitor grouping), and in repository UI/code tasks pair any concurrent `--worktree` (which isolates uncommitted main-workspace edits, NOT committed `HEAD` templates or repo `AGENTS.md`/`DESIGN.md`) with an explicit prompt override marking discarded artifacts and superseded `AGENTS.md`/`DESIGN.md` sections out of bounds (keep active project specs when building within an approved system); and (c) **honest disclosure & post-review adjudication** — always label side-by-side comparisons honestly (**independent blind showdown** vs. **same-direction / same-composition dual execution**), control audit over-nitpicking via **post-review verification + the 2-round Codex cap (+ bounded post-cap convergence)** rather than pre-censorship, and transparently disclose any declined `BLOCK` item (escalating directly to the user instead of running an empty-list re-check when all blockers are declined).

## Milestone Closeout Gate (All Profiles)

For multi-stage tasks, cross-module refactors, or parallel `/swarm` waves (under **every** role including `codex-lead`), Antigravity must verify the **integrated repository snapshot** on four evidence tracks before advancing to a dependent milestone:

1. **Architecture & Entropy**: Follow the canonical milestone gate in `craft-architecture` (`scan-entropy.mjs <repo-root> --fail-on-threshold --changed-since <base> --large-file-lines 800 --max-style-lines 800` for zero-tolerance cycles + unexempted `>800`-line bloat, treating 500 lines purely as a cohesion-check signal — never compress `if/else` into nested ternaries, delete helpful comments, or fragment cohesive single-responsibility modules just to hit a line count, and use top-of-file `craft-exempt: large-file (<reason>)` when a genuinely cohesive `>800`-line module is cleaner intact for reviewer audit; in legacy repos with a v1 `.craft/entropy-baseline.json`, run `--baseline` and the incremental gate as **two separate commands** and require both to pass) when installed, or run the project's equivalent lint/dependency-boundary check; if no scanner is available, record `NOT EXECUTED` honestly — never claim architecture `PASS` from missing tools.
2. **Functional & Contract Tests**: Run affected real build, typecheck, and behavioral/integration tests on the integrated tree.
3. **Visual Branch Coverage** *(whenever UI changed)*: Run `preflight-visual` static scan + live orthogonal coverage across every affected entry, conditional render branch, and empty/error state (unverified branches block `PASS`).
4. **Independent Read-Only Review**: Fresh `--mode exec --stage review --sandbox read-only --milestone <id> --review-round <1|2>` achieving BOTH `SIGN-OFF: PASS` and `ARCHITECTURE: PASS` (max 2 Codex rounds; if R2 hits the cap on confirmed localized defects that are fixed and verified, close out via 1 fresh zero-context read-only `research` subagent capped at 2 convergence passes per [review.md §4.4](./references/review.md#4-post-review-closed-loop-mandatory), while architectural deadlocks/Delete-First rewrites/all-declined disputes still stop for user decision; under `supervisor` and Codex-authored `swapped` diffs, pair Codex R1 with 1 parallel zero-context read-only `research` subagent per [review.md §2.5](./references/review.md#2-dispatch-rules); under `solo`, run equivalent fresh zero-context read-only subagent review per [roles.md §1a](./references/roles.md#1a-solo-execution-matrix-zero-codex-calls)).

## Mode Routing

Load only the reference file needed for the active task:

- **Role switching & ownership matrix**: Read [roles.md](./references/roles.md). Resolve active role via `run_codex.sh --get-role --cwd <repo>`, swap via `--swap-role` or Monitor UI (`standard ↔ swapped`, `supervisor ↔ codex-lead`, `solo → standard`), and preserve all invariants across all 5 profiles.
- **Two-track read-only planning (`plan.md`)**: Read [plan.md](./references/plan.md). Use **Track A (strict blind planning)** for major/irreversible architecture, schema, or cross-layer refactors — pass ONLY the user's verbatim goal + repo pointers (zero Antigravity draft, no artificial output constraints; declare rejected legacy docs/patterns out of bounds on fresh rewrites), run read-only in parallel (`xhigh`/`max`), cap cross-critique at **1 round**, and merge verified trade-offs. Use **Track B (draft plan review)** for routine medium features — Antigravity drafts the plan and hands it to read-only Codex (`high`) for an open-ended natural review against the real codebase, then verifies and finalizes.
- **Implementation delegation (backend, frontend under `swapped`, scripts, pure logic, or review fixes)**: Read [backend.md](./references/backend.md). Route work per the active role in [roles.md](./references/roles.md) (`--stage backend` for backend/logic or `--stage frontend` when Codex owns UI/design under `swapped`/`supervisor`); lock the contract, dispatch with anti-bloat + test-budget guardrails, then audit `git diff` (and inspect rendered UI in a real browser/preview whenever Codex touches frontend).
- **Supervisor / Full-Delegation Mode (`supervisor`)**: Read [backend.md §4](./references/backend.md#4-supervisor-mode-quota-saving-full-delegation) (plus [plan.md](./references/plan.md) for complex milestones and [review.md](./references/review.md) for sign-off gating). Antigravity stays strictly in architect/gatekeeper mode (no production code edits), pipelines read-only lookahead scouting for Milestone N+1 while a fresh Codex session builds Milestone N, verifies every milestone on the host (including visual UI checks), and applies the two-speed fresh read-only sign-off cadence in [review.md §4](./references/review.md#4-post-review-closed-loop-mandatory) (immediate sign-off after immediate-gate milestones before writing Milestone N+1; L0 exemptions per [review.md §1](./references/review.md#1-tiered-review-matrix-l0l3)).
- **Independent code review, pre-commit sign-off & explicit-only visual critique**: Read [review.md](./references/review.md). Follow the L0–L3 tier matrix and two-speed cadence (defer sign-off only for multi-turn local UI/presentation polish until closeout; run immediately for all other non-L0 edits including frontend business/domain logic, backend/persistence/concurrency/auth/contracts/scripts, and standalone single-turn non-L0 changes), pair Codex R1 with 1 parallel zero-context read-only `research` subagent under `supervisor` and Codex-authored `swapped` diffs ([review.md §2.5](./references/review.md#2-dispatch-rules)), verify every finding in source, apply or delegate confirmed fixes per [review.md §4.2](./references/review.md#4-post-review-closed-loop-mandatory)'s active-role ownership when authorized, and bind a **fresh read-only sign-off (`SIGN-OFF: PASS` + `ARCHITECTURE: PASS`)** to the exact commit snapshot or push range before proposing commit/push (with a hard **2-round Codex circuit breaker** plus bounded post-cap fresh zero-context read-only `research` subagent convergence closeout — up to 2 passes — for confirmed localized R2 fixes per [review.md §4.4](./references/review.md#4-post-review-closed-loop-mandatory)). When — and **only** when — the user explicitly requests a visual Design Director critique (*"让小柯审下视觉" / "你当设计总监审一下" / "派干净子代理当设计总监看看"*), resolve the reviewer by [review.md §3c](./references/review.md#3c-visual-design-director-critique-explicit-only-zero-code-edits) precedence (explicit role named in turn > `solo` zero-Codex guard > saved global preference via `run_codex.sh --get-design-director` > non-author side) and run 1 separate zero-code-edit critique — preferring live autonomous browsing when a preview URL is running and falling back to screenshots only for offline/static deliverables (never auto-triggered).
- **Raster image generation & visual collaboration (`imagegen.md`)**: Read [imagegen.md](./references/imagegen.md). Apply Core Rule 8 to raster assets: use **Mode A (Shared-Brief Production)** only after visual direction is approved to batch consistent assets, and **Mode B (Blind Creative Showdown)** for open visual exploration, rejected covers, or head-to-head comparisons (two-way blind parallel execution, `--cwd <project_dir> --isolated-dir "$ISO_DIR"` when old templates are rejected, fresh session on next-round rethinks, plus honest comparison labeling). Inspect every output locally, respect explicit native-generator requests, and fall back cleanly under `solo` or when `codex`/`imagegen` is unavailable.

## Model & Reasoning Effort Policy (`--model`, `--effort`)

Standard calls pass `--effort` explicitly (when omitted, Codex inherits CLI config / model defaults). Default commands omit `--model` so `$CODEX_WORKER_MODEL` or `~/.codex/config.toml` (`model` / `review_model`) applies cleanly across plans — if a user's local config defaults to a separate high-cost Frontier model (e.g., `gpt-6.2-astra` when `gpt-6.2-sol` is Workhorse), pass an explicit Workhorse `--model` during routine dispatch rather than silently inheriting Frontier. Passing `--model` in `--mode review` also overrides `review_model` so local config cannot escalate tiers:

- **Workhorse tier** (planning, frontend/backend, imagegen, L1/L2 review): default account Workhorse model (e.g., `gpt-6.3-astra` where available, or `gpt-6.2-sol` / `gpt-5.4` / `gpt-5.3-codex`)
- **High-spend / L3 tier** (L3 release/high-stakes audit only): `--effort ultra` on the flagship Workhorse model (e.g., `gpt-6.3-astra` + `ultra`) or a dedicated Frontier model (e.g., `gpt-6.2-astra` + `max`) — **approval-gated unless explicitly pre-configured in Monitor presets or requested by the user**

| Task / Review Tier | Model Tier | `--effort` | Authorization & Rationale |
| :--- | :--- | :--- | :--- |
| **Targeted small fixes (`<=3` files / checklist), `resume` diff-trimming, Mode A batched `imagegen`, tiny R2 re-check** | Workhorse (default) | `medium` | Fast, economical, and focused — avoid dragging `>150k`-token sessions for small follow-ups |
| **Routine small/medium frontend & backend features, routine medium plan review, Mode B blind image showdown, L1 routine review, R2 convergence re-check** | Workhorse (default) | `high` | Balanced default for routine coding, Track B draft plan review, independent creative direction, localized audits, and Round 2 blocker verification |
| **Blind planning (default), 1-round critique, complex architecture / cross-layer concurrency / large modules, L2 cross-module R1 review** | Workhorse (default) | `xhigh` | Reserve `xhigh` for high-leverage design, hard concurrency/state-machine work, and deep R1 cross-module audits |
| **High-risk blind planning, extreme race/algorithmic work & L2 high-risk review** (irreversible schema/migrations, auth/permissions, billing, distributed sync, release/signing scripts, large refactors) | Workhorse (default) | `max` | Direct escalation allowed where supported; high yield at lower cost than `ultra` / dedicated Frontier |
| **L3 final-gate audit** (high-stakes release, major merge, unsolved RCA after L2) | Workhorse + `ultra`, or Frontier (`--model`) + `max` | `ultra` / `max` | **Requires explicit user approval** (or explicit user model/tier request / Monitor preset); never auto-trigger |

## Quick Wrapper Usage

Replace `<skill_dir>` with this skill's directory (e.g. `~/.gemini/config/skills/codex-worker`). Omit `--model` by default to inherit `$CODEX_WORKER_MODEL` or `~/.codex/config.toml` (pass `--model <name>` only when intentionally overriding):

```bash
# -1. Resolve or one-click swap active collaboration role (pure Bash, never launches codex)
<skill_dir>/scripts/run_codex.sh --get-role --cwd /path/to/repo
<skill_dir>/scripts/run_codex.sh --swap-role                  # standard <-> swapped, supervisor <-> codex-lead
<skill_dir>/scripts/run_codex.sh --set-role swapped --scope project --cwd /path/to/repo

# 0. Blind independent planning (read-only; omit --model/--effort when covered by Monitor presets)
<skill_dir>/scripts/run_codex.sh \
  --mode exec \
  --stage plan \
  --sandbox read-only \
  --effort xhigh \
  --cwd /path/to/repo \
  --label "Architecture plan: billing service" \
  --prompt "..."

# 1. Implementation task (--stage backend under standard, or --stage frontend under swapped/supervisor;
#    default --effort high for routine small/medium features; escalate to xhigh for complex architecture,
#    cross-layer concurrency/state machines, security, or large modules; use medium for <=3-file targeted fixes;
#    inherits $CODEX_WORKER_SANDBOX or defaults to workspace-write — pass --sandbox danger-full-access
#    when the task needs GPU/Blender, browser QA, system caches, or network)
<skill_dir>/scripts/run_codex.sh \
  --stage backend \
  --cwd /path/to/repo \
  --effort high \
  --label "Backend: billing service" \
  --prompt "..."

# 2. Resume previous session (requires --session; for normal/worktree runs pass the exact `cwd:` printed
#    in Round 1 — if Round 1 used --worktree, pass that worktree path, never the main repo path.
#    For --isolated-dir runs, NEVER pass the temporary `cwd:` back as --cwd; omit --cwd so run_codex.sh
#    restores projectPath and project solo guards automatically, or start a fresh --mode exec on rethinks)
<skill_dir>/scripts/run_codex.sh \
  --mode resume \
  --session "<session_id>" \
  --cwd "<cwd_from_round_1>" \
  --effort medium \
  --label "Trim redundant checks in billing service" \
  --prompt "Keep the core implementation, remove redundant internal null-checks and mock-heavy tests in ..."

# 3a. Quick auxiliary built-in scoped diff scan (no --prompt allowed by Codex CLI;
#     do NOT use as formal milestone/pre-commit sign-off because custom instructions & verdict lines cannot be passed)
<skill_dir>/scripts/run_codex.sh \
  --mode review \
  --effort high \
  --cwd /path/to/repo \
  --label "Quick scoped diff scan" \
  --review-flag --uncommitted

# 3b. Formal read-only sign-off (L1: high, L2 R1: xhigh, L2 high-risk: max,
#     R2 convergence re-check: high or medium for tiny diffs; mechanically capped at 2 rounds per milestone)
<skill_dir>/scripts/run_codex.sh \
  --mode exec \
  --stage review \
  --sandbox read-only \
  --milestone M1 \
  --review-round 1 \
  --effort xhigh \
  --cwd /path/to/repo \
  --label "Final read-only review" \
  --prompt "Perform an unfiltered READ-ONLY Round 1 review of uncommitted git changes using review.md Template 3a..."

# 4. L3 final-gate audit (ONLY after explicit user approval, explicit user request,
#    or when explicitly pre-configured in Monitor presets for the review stage;
#    omit --model / --effort for fields already covered by Monitor presets.
#    When model is not preset, pin --model gpt-6.3-astra with --effort ultra so a
#    separate Frontier default cannot combine with ultra; or pass --model <frontier_model> --effort max)
<skill_dir>/scripts/run_codex.sh \
  --mode exec \
  --stage review \
  --sandbox read-only \
  --model gpt-6.3-astra \
  --effort ultra \
  --cwd /path/to/repo \
  --label "L3 release security audit" \
  --prompt "Perform a read-only L3 release/security audit of uncommitted changes..."
```
