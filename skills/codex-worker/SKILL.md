---
name: codex-worker
description: >-
  Pair Google Antigravity (Gemini) with local OpenAI Codex CLI (`codex exec`) without mentioning
  "Codex" or injecting global rules; complements refactoring/UX skills. Trigger on:
  (1) major architecture/schema ("方案拿不准，先别写代码", "not sure on architecture")
      -> blind read-only planning + max 1 critique;
  (2) backend, API, DB, or UI-free logic ("加上会员订阅", "add billing")
      -> FE/BE split + anti-bloat guardrails;
  (3) saving quota or supervising as tech lead instead of coding
      ("省点额度，你看着弄", "你当总控/大领导监督", "save quota, just supervise")
      -> Supervisor Mode (delegate all coding to fresh Codex per milestone);
  (4) non-trivial edits before commit ("提交前查查有没有坑", "check bugs before commit")
      -> L0-L3 read-only review (cap 2); or
  (5) page illustrations ("首页还差几张配图", "need hero illustrations")
      -> batched Codex `imagegen` with fallback.
---

# Codex Worker (Antigravity × Codex CLI)

Coordinate **Antigravity (Gemini)** and **OpenAI Codex CLI** with explicit role ownership, a zero-noise wrapper script, anti-bloat guardrails, and strict diff gatekeeping — with zero always-on rules or daemon injection.

> **Composable & non-intrusive by design**: This skill runs on the **Antigravity coordinator** side only (`run_codex.sh` mechanically blocks nested re-entry via `CODEX_WORKER_ACTIVE=1`). It respects the user's existing local rules, budgets, and workflows, and never hijacks refactoring, UX polish, or preflight skills (such as `craft-architecture` or `craft-ux-motion`). If another active workflow already schedules an equivalent independent planning or review pass, reuse that pass instead of running a duplicate Codex turn.

> **Wrapper path convention**: Invoke `scripts/run_codex.sh` relative to this skill's installed directory (typically `~/.gemini/config/plugins/codex-worker/skills/codex-worker/scripts/run_codex.sh` for plugin installs, `~/.gemini/config/skills/codex-worker/scripts/run_codex.sh` for global skill-only installs, or `.agents/skills/codex-worker/scripts/run_codex.sh` for project-local installs).

## Role Split

| Role | Owner | Authority |
| :--- | :--- | :--- |
| **Architect, Frontend & Visuals, Gatekeeper** | **Antigravity (Gemini)** | Overall plan, API/data contract, all frontend/UI/UX/copy code, visual art direction, review finding verification & final diff/runtime QA |
| **Independent Co-Planner** | **Codex (Workhorse, `read-only`)** | Blind independent architecture & failure-mode plan on major designs ([plan.md](./references/plan.md)); never sees Antigravity's draft first |
| **Backend, Scripts & Logic-Fix Lead** | **Codex (Workhorse)** | Contract-locked backend services, CLI/build scripts, extracted UI-free pure logic/parsers/state machines, and logic-level review fixes ([backend.md](./references/backend.md)) |
| **Independent Reviewer** | **Codex (L0–L3 tiered, `read-only`)** | Tiered code audit & pre-commit sign-off in a fresh read-only session ([review.md](./references/review.md)); never modifies files during review |
| **Unified Raster Asset Engine** | **Codex (`imagegen`)** | Batched raster image generation and editing under Antigravity's visual brief when using this workflow's image pipeline ([imagegen.md](./references/imagegen.md)) |

> **Opt-in Supervisor / Full-Delegation Mode (Quota-Saving Orchestrator)**: When the user asks Antigravity to conserve quota, act purely as tech lead / supervisor, or delegate all code writing to Codex (especially across ordered multi-milestone roadmaps like `1A → 2 → 1B`), switch cleanly from the default FE/BE split to **Supervisor Mode** ([backend.md §4](./references/backend.md#4-supervisor-mode-quota-saving-full-delegation)): Antigravity writes zero production code by default, locks contracts (preserving blind read-only planning on complex milestones), dispatches each milestone to a **fresh Codex session**, scouts Milestone N+1 **read-only** while Codex builds Milestone N, audits every diff, runs real host tests and visual UI inspection, and enforces the two-speed fresh read-only sign-off cadence in [review.md §4](./references/review.md#4-post-review-closed-loop-mandatory) (`0 P0/P1`; L0 exemptions follow the [review.md §1](./references/review.md#1-tiered-review-matrix-l0l3) matrix).

## Core Rules

1. **Always run through [run_codex.sh](./scripts/run_codex.sh).** The wrapper mechanically enforces `--color never`, isolates noisy MCP/hook logs out of Antigravity's context, prints only the clean `-o` final report, extracts `session_id` and `tokens_used` (requiring strict UUID format on `resume`), blocks nested `run_codex.sh` re-entry (`CODEX_WORKER_ACTIVE=1`), and cancels Codex's entire dedicated process group (with bounded `TERM` → `KILL` escalation) before emitting an interrupted recovery snapshot.
2. **Never blindly accept Codex output.** Always run post-task gatekeeping (`git status --short`, `git diff --stat`, key file/image inspection, real tests/checks) before integrating. For read-only reviews, verify every finding against actual source code first and only edit files when the user has authorized fixing.
3. **Prevent over-defensiveness and test bloat at the gate.** Include the anti-bloat guardrails from [backend.md](./references/backend.md) in every backend prompt. If Codex still adds redundant internal null-checks or mock-heavy tests, strip them before integrating under Standard Split or run `--mode resume --session <session_id>` to trim (in Supervisor Mode, always delegate trimming via `--mode resume` unless the user approves direct edits).
4. **Isolate concurrent edits (caller-enforced).** `run_codex.sh` prevents nested worker re-entry, while parallel edit isolation is owned by the coordinator: whenever Antigravity and Codex edit the same repository concurrently, pass `--worktree` (exec mode) or enforce strict disjoint file ownership (e.g., frontend vs backend/scripts). For planning or review, stay strictly read-only (`--sandbox read-only` or `--mode review`).
5. **Respect user quota, plan availability, and spend limits (agent-enforced).** Always pass `--stage <plan|backend|review|trim|imagegen>` so `run_codex.sh` can apply the user's local `~/.local/state/codex-worker/presets.json` (global or per-project model/effort overrides managed in the **Codex Monitor** side pane). Preset resolution is **per field**: omit `--model` when a preset covers `model` for the target project/stage (treating an explicitly configured high-spend tier such as `--effort ultra` or a dedicated Frontier model like `gpt-6.2-astra` as pre-approved), omit `--effort` when a preset covers `effort`, and **briefly mention the active preset source and field(s) in your normal progress update** (e.g. "using your global/project preset `gpt-6.3-astra · ultra`") so forgotten presets never spend quota silently even if the user no longer opens the side pane. For any field not covered by a preset, pass `--effort` explicitly and confirm the effective model (passing an explicit Workhorse `--model` if `~/.codex/config.toml` defaults to an unpreset high-cost Frontier model). **Never auto-invoke an unpreset high-spend L3 tier (`--effort ultra` or a dedicated high-cost Frontier model) without explicit user approval or explicit user request.** Batch raster image requests into a single run. Once a Codex run is dispatched in the background, **do not poll status or tail logs on short intervals just to report progress** (each extra status turn repays the entire conversation context). Continue productive non-conflicting work (such as parallel blind planning or read-only lookahead) if needed, then wait passively for the completion/failure notification (the user can watch live progress at zero token cost in **Codex Monitor** when installed, or rely on the host's completion notification in skill-only installs); recover immediately on interrupted/failed exits and inspect logs only if a run genuinely stalls past a generous timeout (e.g., 5–10 min).
6. **Auto-run fresh Codex read-only sign-off at the right cadence (fast UI iteration vs. immediate non-L0 gate).** Only **multi-turn iterative** UI/style/copy polish (meeting the [review.md §1](./references/review.md#1-tiered-review-matrix-l0l3) L0 definition) or strictly local frontend presentation/interaction tweaks — with zero impact on frontend business rules/pricing/domain state transitions, backend/API, persistence, concurrency/revision consistency, auth/permissions, cross-layer contracts, or build/release/migration scripts — may defer Codex sign-off across turns: report back immediately after local verification (affected tests/build + live visual QA) noting sign-off is deferred, then run **one** consolidated fresh read-only sign-off before phase closeout or proposing `git commit`/`git push` (batches that remain strictly within [review.md §1](./references/review.md#1-tiered-review-matrix-l0l3)'s L0 definition keep the L0 exemption). **All other non-L0 changes** (including frontend business rules/domain state transitions, backend/API, persistence, concurrency/revision consistency, auth/permissions, cross-layer contracts, build/release/migration scripts, and standalone single-turn non-L0 edits — even if fixed mid-UI polish) require an **immediate** fresh read-only Codex sign-off right after local verification. Never self-review inside the same implementation `session_id`; bind `PASS` (`0 P0/P1`) strictly to the exact commit snapshot (verified staged state with no unstaged drift) or push commit range (`upstream..HEAD`), re-signing if the target changes (Round 1 full audit under a strict realism bar keeping stacked-precondition corner cases as non-blocking `P2`; Round 2 fresh convergence re-check focused on closing Round 1 blockers and new regressions; hard cap: 2 rounds).

## Mode Routing

Load only the reference file needed for the active task:

- **Blind independent planning (major architecture / schema / refactor)**: Read [plan.md](./references/plan.md). Pass ONLY the user's verbatim goal + repo pointers (zero Antigravity draft), run read-only in parallel, run at most **1 cross-critique round** only on material structural divergence, then verify assumptions and merge into one clear proposal.
- **Backend, scripts, pure logic, or logic-level review fixes**: Read [backend.md](./references/backend.md). Prefer delegating logic/script/state-machine work and confirmed logic fixes to Codex (keep only pure visual/CSS/copy or trivial 1–5 line edits in Antigravity); lock the contract, dispatch with anti-bloat + test-budget guardrails, then audit `git diff`.
- **Supervisor / Full-Delegation Mode (quota-saving orchestrator)**: Read [backend.md §4](./references/backend.md#4-supervisor-mode-quota-saving-full-delegation) (plus [plan.md](./references/plan.md) for complex milestones and [review.md](./references/review.md) for sign-off gating). Antigravity stays strictly in architect/gatekeeper mode (no production code edits), pipelines read-only lookahead scouting for Milestone N+1 while a fresh Codex session builds Milestone N, verifies every milestone on the host (including visual UI checks), and applies the two-speed fresh read-only sign-off cadence in [review.md §4](./references/review.md#4-post-review-closed-loop-mandatory) (immediate sign-off after immediate-gate milestones before writing Milestone N+1; L0 exemptions per [review.md §1](./references/review.md#1-tiered-review-matrix-l0l3)).
- **Independent code review & pre-commit sign-off**: Read [review.md](./references/review.md). Follow the L0–L3 tier matrix and two-speed cadence (defer sign-off only for multi-turn local UI/presentation polish until closeout; run immediately for all other non-L0 edits including frontend business/domain logic, backend/persistence/concurrency/auth/contracts/scripts, and standalone single-turn non-L0 changes), verify every finding in source, delegate logic fixes to Codex when authorized, and bind a **fresh read-only sign-off (`0 P0/P1`)** to the exact commit snapshot or push range before proposing commit/push (with a hard **2-round circuit breaker**).
- **Unified raster image generation / editing**: Read [imagegen.md](./references/imagegen.md). Antigravity owns art direction, aspect ratio, and layout negative space while automatically routing single or batched raster assets through Codex (`imagegen`). Respect explicit requests to use Antigravity's native generator, and fall back gracefully if `codex` or `imagegen` is unavailable on the user's account.

## Model & Reasoning Effort Policy (`--model`, `--effort`)

Standard calls pass `--effort` explicitly (when omitted, Codex inherits CLI config / model defaults). Default commands omit `--model` so `$CODEX_WORKER_MODEL` or `~/.codex/config.toml` (`model` / `review_model`) applies cleanly across plans — if a user's local config defaults to a separate high-cost Frontier model (e.g., `gpt-6.2-astra` when `gpt-6.2-sol` is Workhorse), pass an explicit Workhorse `--model` during routine dispatch rather than silently inheriting Frontier. Passing `--model` in `--mode review` also overrides `review_model` so local config cannot escalate tiers:

- **Workhorse tier** (planning, backend, imagegen, L1/L2 review): default account Workhorse model (e.g., `gpt-6.3-astra` where available, or `gpt-6.2-sol` / `gpt-5.4` / `gpt-5.3-codex`)
- **High-spend / L3 tier** (L3 release/high-stakes audit only): `--effort ultra` on the flagship Workhorse model (e.g., `gpt-6.3-astra` + `ultra`) or a dedicated Frontier model (e.g., `gpt-6.2-astra` + `max`) — **approval-gated unless explicitly pre-configured in Monitor presets or requested by the user**

| Task / Review Tier | Model Tier | `--effort` | Authorization & Rationale |
| :--- | :--- | :--- | :--- |
| **Targeted fixes, `resume` diff-trimming, `imagegen`** | Workhorse (default) | `medium` | Fast, economical, and focused |
| **Standard backend features & L1 routine review** | Workhorse (default) | `high` | Strong rigor without over-engineering |
| **Blind planning (default), 1-round critique, hard architecture/concurrency & L2 cross-module review** | Workhorse (default) | `xhigh` | High-leverage default for parallel blind design and multi-file closeout |
| **High-risk blind planning & L2 review** (irreversible schema/migrations, auth/permissions, billing, distributed sync, release/signing scripts, large refactors) | Workhorse (default) | `max` | Direct escalation allowed where supported; high yield at lower cost than `ultra` / dedicated Frontier |
| **L3 final-gate audit** (high-stakes release, major merge, unsolved RCA after L2) | Workhorse + `ultra`, or Frontier (`--model`) + `max` | `ultra` / `max` | **Requires explicit user approval** (or explicit user model/tier request / Monitor preset); never auto-trigger |

## Quick Wrapper Usage

Replace `<skill_dir>` with this skill's directory (e.g. `~/.gemini/config/skills/codex-worker`). Omit `--model` by default to inherit `$CODEX_WORKER_MODEL` or `~/.codex/config.toml` (pass `--model <name>` only when intentionally overriding):

```bash
# 0. Blind independent planning (read-only; omit --model/--effort when covered by Monitor presets)
<skill_dir>/scripts/run_codex.sh \
  --mode exec \
  --stage plan \
  --sandbox read-only \
  --effort xhigh \
  --cwd /path/to/repo \
  --prompt "..."

# 1. Standard backend / pure-logic task (use --effort xhigh for hard concurrency/architecture;
#    optional --label sets a short title in the Codex Monitor side pane)
<skill_dir>/scripts/run_codex.sh \
  --stage backend \
  --cwd /path/to/repo \
  --effort high \
  --sandbox workspace-write \
  --label "Backend: billing service" \
  --prompt "..."

# 2. Resume previous session (requires --session; pass the exact `cwd:` printed in Round 1 —
#    if Round 1 used --worktree, pass that worktree path, never the main repo path)
<skill_dir>/scripts/run_codex.sh \
  --mode resume \
  --session "<session_id>" \
  --cwd "<cwd_from_round_1>" \
  --effort medium \
  --prompt "Keep the core implementation, remove redundant internal null-checks and mock-heavy tests in ..."

# 3a. Built-in scoped review (uncommitted / --base main / --commit <sha>; no --prompt allowed by Codex CLI)
<skill_dir>/scripts/run_codex.sh \
  --mode review \
  --effort xhigh \
  --cwd /path/to/repo \
  --review-flag --uncommitted

# 3b. Custom-criteria read-only audit with explicit scope (L1: high, L2: xhigh, L2 high-risk: max;
#     omit --effort when already configured in Monitor presets for the review stage)
<skill_dir>/scripts/run_codex.sh \
  --mode exec \
  --stage review \
  --sandbox read-only \
  --effort xhigh \
  --cwd /path/to/repo \
  --prompt "Audit uncommitted git changes for real reproducible bugs, contract drift, race conditions, and boundary failures."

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
  --prompt "Perform a read-only L3 release/security audit of uncommitted changes..."
```
