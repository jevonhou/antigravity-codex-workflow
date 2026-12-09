# Backend & Pure-Logic Delegation Guide

Antigravity owns the overall architecture, API/data contract, and all frontend/UI/visual/copy code.
Codex owns independent backend implementation and extracted UI-free pure logic modules within that contract.

## 0. Dispatch Threshold (Leverage Each Model's Strengths)

- **Delegate to Codex (default for logic & precision execution)**: Backend modules, APIs, database/migrations, CLI/build/shell scripts, algorithms, data processing, tough RCA, **UI-free frontend logic** (state machines, sync/concurrency queues, offline caching, parsers), and **confirmed logic-level fixes from code reviews** where strict step-by-step boundary rigor matters.
- **Do directly in Antigravity**: Frontend UI/CSS/visual layout polish, copy/docs edits, and truly trivial 1–5 line typos or wiring adjustments with zero state, parser, or contract risk.
- **Opt-in exception — Supervisor / Full-Delegation Mode (Section 4)**: When the user explicitly asks Antigravity to conserve quota, supervise only, or have Codex write all code, delegate **all** implementation milestones (including frontend/wiring/tests) to fresh Codex sessions while Antigravity retains architecture, contracts, diff review, and host/visual QA.

## 1. Pre-Dispatch Checklist (Antigravity)

Before invoking Codex:

1. Lock down **scope & writable paths** (e.g., `backend/` only; never touch `frontend/`).
2. Define a **minimal API / data contract** (endpoints, request/response shapes, status codes, error format) so Codex does not invent defensive fallbacks for unknown callers.
3. Choose the **reasoning effort** (`--effort`):
   - `high` (default): standard endpoints, CRUD/business logic, migrations.
   - `xhigh` (or `max` only for the hardest race/algorithmic problems): complex architecture, concurrency/transactions, tricky root-cause debugging.
   - `medium`: small targeted follow-ups and `resume` trim passes.
4. Set an explicit **test budget**:
   - `smoke-only`: prototype or small change — run existing checks + 1 happy-path smoke check.
   - `high-signal` (default for production features): core business rules, real boundary errors, and main integration path only.

## 2. Backend Prompt Template

Include the contract, ownership scope, and the **Anti-Bloat & Engineering Guardrails** block verbatim in every backend task:

```text
OWNERSHIP & SCOPE:
- You own the backend implementation under <backend_dir>. Do NOT modify frontend files or unrelated modules.
- Internal backend architecture and implementation choices are yours within the contract below.

CONTRACT:
<endpoints, schemas, auth/DB expectations, runtime/port>

ANTI-BLOAT & ENGINEERING GUARDRAILS (STRICT):
1. Single-boundary validation only: Validate and sanitize inputs ONLY at external boundaries (HTTP handlers, CLI args, external I/O). Internal services/helpers MUST trust typed inputs and fail fast — do NOT add repeated null-checks, speculative fallbacks, or silent try/except blocks that swallow errors.
2. Zero speculative abstraction: Do NOT create single-use factories, unnecessary wrapper classes, unused config flags, or backwards-compatibility shims for greenfield code.
3. High-signal test budget (<smoke-only OR max N focused tests>):
   - Do NOT write tests for language/framework behavior, trivial getters/setters, or heavy-mock tests that only assert mock return values.
   - Write ONLY concise, high-signal tests covering core business rules, real failure modes, and key end-to-end API behavior.
   - Keep total test code concise and proportional to production code.

HANDOFF REPORT (keep concise):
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
3. **Act on bloat immediately**:
   - Small excess: trim directly before integrating under Standard Split (in Supervisor Mode §4, send a targeted `--mode resume` trim to Codex instead unless the user approves direct edits).
   - Substantial excess or contract drift: call `<skill_dir>/scripts/run_codex.sh --mode resume --session <session_id> --cwd "<cwd_from_round_1>" --effort medium` with exact instructions on what to strip or align (pass the exact `cwd:` printed in Round 1 — i.e., the created worktree path if `--worktree` was used, never the main repo path).
4. Run the real backend + frontend integration check yourself before reporting completion to the user.
5. **Interrupted or missing-summary recovery**: If `run_codex.sh` exits `interrupted` or fails before writing `-o`, check the reported `cwd:` (worktree path), `session_id:`, and `--- WORKTREE CHANGES ---` (`git -C <cwd> diff --stat`) **before** re-running anything. If the code edits are already complete on disk, verify and review that diff directly instead of spending another Codex turn; if only partially done, resume with `--mode resume --session <session_id> --cwd "<cwd>"` and explicitly tell Codex to inspect existing uncommitted changes first and finish only the remaining work without redoing completed edits.

## 4. Supervisor Mode (Quota-Saving Full Delegation)

Use this mode **only when the user opts in** (for example: asking Antigravity to save quota, act purely as tech lead / supervisor, or delegate all code writing to Codex across an ordered roadmap). Default workflows stay on the Standard Split above.

1. **Orchestrator-only boundary**: Antigravity writes **zero production code** by default and focuses strictly on codebase reconnaissance, architecture & contract locking, task slicing, diff auditing, host verification, and visual QA.
2. **Fresh Codex session per milestone**: Break multi-part work into clean sequential milestones (e.g., `1A → 2 → 1B`) and launch a **new** `--mode exec` session for each milestone (with a clear `--label` for Codex Monitor, locked contract, anti-bloat guardrails, and test budget). Use `--mode resume` only for targeted trims or fixes inside the same milestone — never carry one long session across unrelated milestones.
3. **Preserve blind planning where it matters**: For complex, risky, or ambiguous milestones, still run blind read-only planning ([plan.md](./plan.md)) and converge on a locked contract before dispatching the coding Codex. For straightforward milestones whose design is already clear, skip blind planning and dispatch directly.
4. **Read-only lookahead pipelining (zero write conflict)**: While Codex executes Milestone `N` in the background, Antigravity may scout Milestone `N+1` in **strictly read-only mode** (inspect entry points, verify assumptions, draft the next contract and constraints) with **zero writes to tracked repository files**. Under Antigravity's native **Orchestrator** mode, routine read-only searches stay lightweight via the Orchestrator/Executor split (and on single-model setups, broad scouting can be delegated to a lightweight read-only subagent) so top-tier model quota stays lean. As soon as Milestone `N` passes diff review, host verification, **and any immediate-gate read-only sign-off required by [review.md §4](./review.md#4-post-review-closed-loop-mandatory)** (when Milestone `N` falls in the immediate-gate bucket, such as backend/persistence/contract/domain-logic work) — and Milestone `N+1`'s lookahead assumptions and locked contract are re-checked against Milestone `N`'s landed code — Milestone `N+1` dispatches immediately with zero wait waste.
5. **UI / visual discipline**: When Codex implements UI or styling changes under Supervisor Mode, Antigravity MUST lock explicit layout, spacing, copy, and visual constraints in the dispatch prompt and **visually inspect the actual rendered output** after delivery. If fine visual polish still misses the mark, either send a targeted follow-up spec to Codex or ask the user before making a direct CSS tweak.
6. **Per-milestone host QA + two-speed sign-off**: Never rely solely on Codex's sandbox test report — run real host tests/integration checks after every milestone (under native **Orchestrator** mode, the cheaper Executor model handles these post-milestone builds and test runs cleanly), and enforce the two-speed fresh read-only Codex sign-off cadence in [review.md §4](./review.md#4-post-review-closed-loop-mandatory) (`0 P0/P1` bound to the exact commit snapshot or push range; immediate sign-off after immediate-gate milestones before writing Milestone `N+1`, deferred batch sign-off for purely iterative local UI/presentation milestones, and L0 exemptions strictly per [review.md §1](./review.md#1-tiered-review-matrix-l0l3)).
7. **Zero-polling wait & milestone context hygiene**: After dispatching a background Codex run, do NOT poll `manage_task` or tail logs on short intervals just to report progress — in a long thread, each extra status turn repays the entire 200K+ context window for a one-line update. Once any productive parallel work (blind planning or Milestone `N+1` read-only lookahead) is done, wait passively for the completion/failure notification (the user can watch live progress at zero token cost in **Codex Monitor** when installed, or rely on the host's completion notification in skill-only installs), recover immediately per Section 3.5 if it exits interrupted/failed, set a generous stall-check timeout (e.g., 5–10 min), and between major milestones on long roadmaps recommend `/compact` or a fresh conversation so context does not snowball across turns.
