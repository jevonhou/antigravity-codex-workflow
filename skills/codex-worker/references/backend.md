# Implementation Delegation Guide (Role-Aware)

Ownership follows the active collaboration profile in [roles.md](./roles.md) (resolve via `run_codex.sh --get-role --cwd <repo>` before dispatching). Antigravity always coordinates the host, locks contracts, audits diffs, and runs real host/visual QA.

## 0. Dispatch Threshold (Driven by Active Role)

- **`standard` (default)**: Delegate backend modules, APIs, database/migrations, CLI/build/shell scripts, algorithms, data processing, tough RCA, **UI-free frontend logic** (state machines, sync/concurrency queues, offline caching, parsers), and **confirmed logic-level fixes from code reviews** to Codex (`--stage backend`); Antigravity owns frontend UI/CSS/visual layout polish, copy/docs edits, and trivial 1–5 line wiring edits. *(Exception: when the user explicitly requests a head-to-head UI/page creative showdown under `standard`, you may dispatch Codex with `--stage frontend --worktree` in parallel under Core Rule 8 to isolate Codex from Antigravity's uncommitted main-workspace UI edits — and if rebuilding from a rejected UI, also explicitly declare committed legacy templates and superseded `DESIGN.md`/`AGENTS.md` sections out of bounds.)*
- **`swapped` (Codex leads frontend & UI design)**: Delegate **frontend/UI/visual architecture, components, layout polish, and design-system craft** to Codex (`--stage frontend`) while Antigravity owns backend/APIs, orchestration, and **real browser/desktop visual QA** on Codex's rendered output. Keep file ownership strictly disjoint when editing frontend and backend concurrently (or pass `--worktree`).
- **`supervisor` (Section 4 — full delegation)**: Delegate **all** implementation milestones (frontend + backend + wiring + tests) to fresh Codex sessions while Antigravity retains architecture, contracts, diff review, and host/visual QA.
- **`codex-lead` (Codex leads architecture/contracts/review)**: Antigravity writes frontend and backend implementation directly while using Codex strictly for read-only architectural proposals ([plan.md](./plan.md)) and independent read-only review ([review.md](./review.md)).
- **`solo` (Antigravity Solo — zero Codex calls)**: Do not invoke `run_codex.sh` for implementation, planning, or review; Antigravity implements directly and delegates blind planning/review to fresh zero-context read-only subagents per [roles.md §1a](./roles.md#1a-solo-execution-matrix-zero-codex-calls).

## 1. Pre-Dispatch Checklist (Antigravity)

Before invoking Codex:

1. Lock down **scope & writable paths** matching the active role (e.g., `backend/` under `standard`, `frontend/` under `swapped`, or explicit milestone paths under `supervisor`).
2. Define a **minimal API / data contract** (endpoints, request/response shapes, status codes, error format). For `--stage frontend` tasks, follow **Core Rule 8** in [SKILL.md](../SKILL.md#core-rules): lock explicit design tokens, layout, and styling specs **only when** an active `DESIGN.md`/design system or approved user direction applies; for open-ended UI exploration, head-to-head UI showdowns, or user-rejected UI rewrites, pass only verbatim user feedback, real product facts, functional/API contracts, and platform/responsive bounds (zero coordinator wireframes/palettes; use `--worktree` during head-to-head UI showdowns to isolate Codex from Antigravity's uncommitted main-workspace UI edits, AND explicitly declare discarded committed UI templates or superseded `DESIGN.md`/`AGENTS.md` sections out of bounds when rebuilding from scratch), and disclose honestly when comparing outputs side by side.
3. Choose the **reasoning effort** (`--effort`):
   - `high` (default): routine small/medium frontend or backend features, CRUD/business logic, standard components, and migrations.
   - `xhigh`: complex architecture, cross-layer concurrency/state machines, security/auth boundaries, tricky root-cause debugging, or large multi-module implementations.
   - `max`: the hardest race conditions, distributed/algorithmic problems, or irreversible high-risk migrations.
   - `medium`: targeted small fixes (`<=3` files or an explicit fix checklist) and `resume` trim passes.
   - Never pass `ultra` without explicit user approval (`run_codex.sh` accepts `low|medium|high|xhigh|max|ultra` only).
4. Choose the **sandbox mode** (`--sandbox`):
   - Default is `workspace-write` (or `$CODEX_WORKER_SANDBOX` when set for non-read-only `exec` stages).
   - Pass `--sandbox danger-full-access` (or omit `--sandbox` when `$CODEX_WORKER_SANDBOX=danger-full-access`) for write/run tasks that legitimately need host resources blocked by OS sandboxes — such as Blender/Metal/GPU rendering, browser/Playwright runners, local daemon/network access, package installs, or external tool caches.
   - `--mode exec --stage plan|review` and `--mode review` mechanically default/lock to `read-only` and never elevate via `$CODEX_WORKER_SANDBOX` (only an explicit `--sandbox` CLI flag overrides `--mode exec --stage review`, reserved exclusively for zero-code-edit live visual critique in [review.md §3c](./review.md#3c-visual-design-director-critique-explicit-only-zero-code-edits) Mode A); `--mode resume` without `--sandbox` preserves the resumed session's sandbox (pass `--sandbox read-only` explicitly when resuming a read-only planning/review thread).
5. Set an explicit **test budget**:
   - `smoke-only`: prototype or small change — run existing checks + 1 happy-path smoke check.
   - `high-signal` (default for production features): core business rules, real boundary errors, and main integration path only.
6. Set a plain-language **`--label`** and prompt in the **user's active conversation language**, and instruct Codex to write its handoff report in that same natural language (keeping code identifiers, file paths, and commands verbatim) so Codex Monitor stays immediately readable.

## 2. Implementation Prompt Template

Include the contract, ownership scope, and the **Anti-Bloat & Engineering Guardrails** block in every implementation task (adapt `<owned_dir>` and `<forbidden_dir>` to `backend/` under `standard` or `frontend/` under `swapped`, and write the task brief in the user's conversation language):

```text
OWNERSHIP & SCOPE:
- You own the implementation under <owned_dir>. Do NOT modify <forbidden_dir> or unrelated modules.
- Internal architecture and implementation choices are yours within the contract below.

CONTRACT:
<endpoints, schemas, auth/DB expectations, runtime/port>

ANTI-BLOAT & ENGINEERING GUARDRAILS (STRICT):
1. Single-boundary validation only: Validate and sanitize inputs ONLY at external boundaries (HTTP handlers, CLI args, external I/O). Internal services/helpers MUST trust typed inputs and fail fast — do NOT add repeated null-checks, speculative fallbacks, or silent try/except blocks that swallow errors.
2. Zero speculative abstraction: Do NOT create single-use factories, unnecessary wrapper classes, unused config flags, or backwards-compatibility shims for greenfield code.
3. High-signal test budget (<smoke-only OR max N focused tests>):
   - Do NOT write tests for language/framework behavior, trivial getters/setters, or heavy-mock tests that only assert mock return values.
   - Write ONLY concise, high-signal tests covering core business rules, real failure modes, and key end-to-end API behavior.
   - Keep total test code concise and proportional to production code.
4. Module boundaries, cohesion-first sizing & Delete-First stop line:
   - Strictly honor the finalized Module Responsibility & Boundary Contract: never mix write side effects into read-only projections, never duplicate domain state derivation in frontend presentation layers, and never leave superseded parallel branches behind.
   - **Judge size by cohesion, never by raw line count**: split a file only when it mixes unrelated responsibilities. Never delete helpful comments, rewrite clear `if/else` into nested ternaries, shorten clear identifiers, line-golf, or chop a cohesive module into shallow `helpers`/`part2` fragments just to stay under 500 or 800 lines. A genuinely cohesive single-responsibility file may remain intact past 500 lines (and past 800 lines with an explicit top-of-file `craft-exempt: large-file (<reason>)` comment for transparent review).
   - If you hit a **Delete-First stop line** (see `craft-architecture`: user rejected the UI/UX direction, target module is oversized with tangled mixed responsibilities, or you are about to layer a 2nd structural rework patch onto an already oversized tangled file), **stop patching immediately** and report a Delete-First assessment (replace view/module vs. localized refactor) before writing further patches.
5. Frontend / UI visual self-check boundary (include for `--stage frontend` tasks; translate into the user's conversation language while keeping all bounds intact):
   - Focus on clean UI implementation plus static checks (typecheck/lint), targeted unit tests, and clean build/compile.
   - For genuine visual/layout/design tasks, you MAY run **1 bounded visual self-check pass** using the project's existing preview or dev server (capture 1–3 key viewport/state screenshots, inspect via `view_image`, fix obvious visual defects once, and list screenshot paths in your handoff) so Codex's visual craft stays sharp.
   - Do NOT build heavyweight ad-hoc mock shells/apps from scratch, do NOT run multi-step heavy iOS/desktop simulator end-to-end sweeps (Antigravity owns full host/device QA), do NOT loop through repeated screenshot micro-tweaks, and skip screenshots completely for logic-only/state-only frontend edits.

HANDOFF REPORT (concise, in the user's conversation language in plain natural prose; keep code identifiers, file paths, and commands verbatim):
- Files created/modified
- Any necessary contract adjustments (highlight clearly)
- Exact start/verify and test commands with real pass/fail output
```

## 3. Post-Task Gatekeeping (Mandatory)

After `run_codex.sh` returns:

1. Run `git status --short` and `git diff --stat` (or inspect the worktree branch if `--worktree` was used).
2. **Check for bloat red flags**:
   - Unexpected new files outside the agreed backend/module scope
   - Test line count wildly exceeding implementation line count without justification
   - Repeated `if x is None` / `try/except Exception` wrappers inside internal helpers
3. **Act on bloat & control `--mode resume` context bloat**:
   - Small excess or clear review micro-fixes (`<=30` lines of logic/state cleanup): trim or close directly when Antigravity is authorized to edit under `standard` or `swapped` (in Supervisor Mode §4, delegate to Codex unless the user approves direct edits).
   - Substantial excess or contract drift:
     - Use `<skill_dir>/scripts/run_codex.sh --mode resume --session <session_id> --cwd "<cwd_from_round_1>" --effort medium` **only when** the prior session is still lean (e.g., `<150k` tokens) and needs active in-thread context (for normal/worktree runs, pass the exact `cwd:` printed in Round 1 — i.e., the created worktree path if `--worktree` was used, never the main repo path; for `--isolated-dir` runs, **omit `--cwd`** so `run_codex.sh` restores `projectPath` and preserves project-scoped `solo` guards without leaking the temp dir into Monitor).
     - When the prior session context is already bloated (`>150k` tokens) and the rework scope is explicit (`<=3` files or a clear checklist), open a **fresh short-prompt `--mode exec --stage <same_stage> --cwd "<cwd_from_round_1>" --effort medium`** (preserving the original worktree path if Round 1 used `--worktree`) instead of replaying 200k–360k tokens via `resume`.
4. Run the real backend + frontend integration check yourself (and inspect rendered UI in a real browser/preview whenever Codex edited frontend files) and complete the **Milestone Closeout Gate** in [SKILL.md](../SKILL.md#milestone-closeout-gate-all-profiles) before reporting completion or advancing to a dependent milestone.
5. **Interrupted or missing-summary recovery**: If `run_codex.sh` exits `interrupted` or fails before writing `-o`, check the reported `cwd:` (worktree path), `session_id:`, and `--- WORKTREE CHANGES ---` (`git -C <cwd> diff --stat`) **before** re-running anything. If the code edits are already complete on disk, verify and review that diff directly instead of spending another Codex turn; if only partially done, resume with `--mode resume --session <session_id> --cwd "<cwd>"` and explicitly tell Codex to inspect existing uncommitted changes first and finish only the remaining work without redoing completed edits.

## 4. Supervisor Mode (Quota-Saving Full Delegation)

Use this mode when the active role is `supervisor` (switched via Codex Monitor, `run_codex.sh --set-role supervisor`, or an explicit user request to conserve Antigravity quota, supervise only, or delegate all code writing to Codex across an ordered roadmap). Default workflows stay on the active profile from [roles.md](./roles.md).

1. **Orchestrator-only boundary**: Antigravity writes **zero production code** by default and focuses strictly on codebase reconnaissance, architecture & contract locking, task slicing, diff auditing, host verification, and visual QA.
2. **Fresh Codex session per milestone**: Break multi-part work into clean sequential milestones (e.g., `1A → 2 → 1B`) and launch a **new** `--mode exec` session for each milestone (with a clear `--label` for Codex Monitor, locked contract, anti-bloat guardrails, and test budget). Use `--mode resume` only for targeted trims or fixes inside the same milestone — never carry one long session across unrelated milestones.
3. **Preserve two-track planning where it matters**: Follow [plan.md §1](./plan.md#1-choose-the-planning-track) by milestone risk — run strict blind read-only planning (Track A) and converge on a locked contract for complex, risky, or irreversible milestones; skip planning for trivial or obviously reversible milestones; and default to Track B (Antigravity draft → natural read-only Codex review) for remaining routine medium milestones.
4. **Read-only lookahead pipelining (zero write conflict)**: While Codex executes Milestone `N` in the background, Antigravity may scout Milestone `N+1` in **strictly read-only mode** (inspect entry points, verify assumptions, draft the next contract and constraints) with **zero writes to tracked repository files**. Under Antigravity's native **Orchestrator** mode, routine read-only searches stay lightweight via the Orchestrator/Executor split (and on single-model setups, broad scouting can be delegated to a lightweight read-only subagent) so top-tier model quota stays lean. As soon as Milestone `N` passes diff review, host verification, **and any immediate-gate read-only sign-off required by [review.md §4](./review.md#4-post-review-closed-loop-mandatory)** (when Milestone `N` falls in the immediate-gate bucket, such as backend/persistence/contract/domain-logic work) — and Milestone `N+1`'s lookahead assumptions and locked contract are re-checked against Milestone `N`'s landed code — Milestone `N+1` dispatches immediately with zero wait waste.
5. **UI / visual discipline**: When Codex implements UI or styling changes under Supervisor Mode, follow **Core Rule 8**: lock explicit layout, spacing, copy, and visual specs **when** an active design system or approved user direction applies (while keeping open-ended visual exploration or user-rejected UI rewrites free of coordinator micro-constraints and explicitly marking superseded `DESIGN.md`/UI rules out of bounds), and **visually inspect the actual rendered output** after delivery. If fine visual polish still misses the mark, either send a targeted follow-up spec to Codex or ask the user before making a direct CSS tweak.
6. **Per-milestone host QA + unified closeout gate**: Never rely solely on Codex's sandbox test report — run real host tests/integration checks after every milestone (under native **Orchestrator** mode, the cheaper Executor model handles these post-milestone builds and test runs cleanly), complete the **Milestone Closeout Gate** in [SKILL.md](../SKILL.md#milestone-closeout-gate-all-profiles), and enforce the two-speed fresh read-only sign-off cadence in [review.md §4](./review.md#4-post-review-closed-loop-mandatory) (`SIGN-OFF: PASS` + `ARCHITECTURE: PASS` bound to the exact commit snapshot or push range; immediate sign-off after immediate-gate milestones before writing Milestone `N+1`, deferred batch sign-off for purely iterative local UI/presentation milestones, and L0 exemptions strictly per [review.md §1](./review.md#1-tiered-review-matrix-l0l3)). Because Codex authors the full stack in `supervisor` mode, pair every non-L0 formal Codex R1 review with **1 parallel fresh zero-context read-only `research` subagent** ([review.md §2.5](./review.md#2-dispatch-rules)) to prevent same-vendor blind spots, merge both reports before fixing once, and only re-run the subagent in R2 if it caught confirmed blockers Codex R1 missed.
7. **Zero-polling wait & milestone context hygiene**: After dispatching a background Codex run, do NOT poll `manage_task` or tail logs on short intervals just to report progress — in a long thread, each extra status turn repays the entire 200K+ context window for a one-line update. Once any productive parallel work (blind planning or Milestone `N+1` read-only lookahead) is done, wait passively for the completion/failure notification (the user can watch live progress at zero token cost in **Codex Monitor** when installed, or rely on the host's completion notification in skill-only installs), recover immediately per Section 3.5 if it exits interrupted/failed, set a generous stall-check timeout (e.g., 5–10 min), and between major milestones on long roadmaps recommend `/compact` or a fresh conversation so context does not snowball across turns.
