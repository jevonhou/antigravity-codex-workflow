# Independent Code Review Guide (L0–L3 Tiered Audit)

Use Codex as an independent, read-only second pair of eyes before closing out non-trivial changes. Match model tier and reasoning effort to actual risk so quota goes where audit yield is highest.

## 1. Tiered Review Matrix (L0–L3)

Standard calls pass `--effort` explicitly (omitting `--effort` inherits CLI config / model defaults). Model recommendations below distinguish routine Workhorse tiers (e.g., `gpt-6.3-astra` where available, or `gpt-6.2-sol` / account default) from approval-gated L3 high-spend tiers (`gpt-6.3-astra` + `ultra`, or a dedicated Frontier model such as `gpt-6.2-astra` + `max`) — check the effective model if `~/.codex/config.toml` defaults to a separate high-cost Frontier model and pass an explicit Workhorse `--model` for L1/L2:

| Tier | Model Tier & Effort | When to Trigger | Authorization |
| :--- | :--- | :--- | :--- |
| **L0 Skip** | None | Pure docs/copy/comment edits or isolated CSS/style tweaks with zero logic, state, contract, or build impact | Self-check + normal verification |
| **L1 Routine / R2 Re-Check** | Workhorse (e.g. `gpt-6.3-astra`) + `high` (`medium` for tiny R2 fixes) | Standard single-module feature, normal bugfix, medium localized change, or Round 2 convergence re-check | Auto-trigger allowed |
| **L2 Deep (R1 Default)** | Workhorse (e.g. `gpt-6.3-astra`) + `xhigh` | Cross-module or frontend+backend R1 closeout, multi-file refactor, async/concurrency race conditions, pre-commit closeout after multi-round edits | Auto-trigger allowed |
| **L2 Deep (High-Risk)** | Workhorse (e.g. `gpt-6.3-astra`) + `max` | Auth/permissions, data persistence/migrations, billing/payments, build/release/signing scripts, complex cross-layer refactors | Auto-trigger allowed (strong audit yield at lower cost than `ultra` / dedicated Frontier) |
| **L3 Final Gate** | Workhorse + `ultra`, or Frontier (e.g. `gpt-6.2-astra`) + `max` | High-stakes release/security final audit, major branch merge, or tough bugs that L2 (`xhigh`/`max`) failed to uncover | **Must ask user first** (or run directly when explicitly requested or pre-configured in Monitor presets) |

## 2. Dispatch Rules

1. **Strictly read-only**:
   - For Codex's built-in scoped diff review, run `<skill_dir>/scripts/run_codex.sh --mode review` with `--review-flag --uncommitted`, `--base <branch>`, or `--commit <sha>` (**without** `--prompt`, because `codex exec review` forbids combining scope flags with a custom prompt; the wrapper enforces `-s read-only` and overrides `review_model` whenever `--model` is passed). Because `--prompt` is unavailable here, still pass a natural-language `--label`, or use the `--mode exec --stage review --sandbox read-only` form below whenever you need to enforce output language and custom review criteria.
   - For custom review criteria (the template below) with explicit git diff / branch / file scope, run `<skill_dir>/scripts/run_codex.sh --mode exec --stage review --sandbox read-only --prompt "..."` (omit `--model`/`--effort` for fields already covered by Monitor presets; or use `--mode review --prompt "..."` without `--review-flag`).
2. **State the tier in progress updates**: Tell the user which model and reasoning tier is running (e.g., `L2 read-only review: gpt-6.3-astra + xhigh`).
3. **Never let the reviewer edit files**: Findings come back as a structured report first; edits happen only after Antigravity verifies each item in real source code.

## 3. Review Prompt Template

Tailor focus areas to the diff, write `--label` and the prompt in the user's active conversation language, and keep the noise-suppression block so output stays high-signal:

```text
Perform a strict READ-ONLY audit of the current changes (do NOT modify any files).

FOCUS AREAS:
- Real, reproducible functional bugs, logic flaws, and unhandled failure paths
- Cross-layer contract drift (frontend/backend/API/IPC/schema compatibility)
- Async/state race conditions, stale closures, leaked credentials or resources
- Security, auth/permission boundaries, persistence/migrations, and build/release scripts
- Regressions or unintended side effects introduced by recent edits

EXECUTION DISCIPLINE (FAST & HIGH-SIGNAL):
- Ground your audit in careful static source reading plus existing targeted unit tests / typechecks.
- Only run a minimal targeted verification command for genuinely ambiguous concurrency/auth edge cases — do NOT write large ad-hoc in-memory test harnesses or mock frameworks inside the read-only sandbox.

NOISE SUPPRESSION (STRICT):
- Do NOT report style nitpicks, formatting preferences, or speculative "nice-to-have" refactors.
- Do NOT ask for redundant internal null-checks or defensive wrappers that violate single-boundary validation.

OUTPUT FORMAT (grouped by severity: Blocker [P0/P1] vs Advisory [P2]; write findings and summaries in the user's conversation language in plain natural prose, keeping file paths, symbols, commands, and the final SIGN-OFF verdict line verbatim):
- **Blocker [P0/P1] (blocks sign-off)** ONLY for concrete, reproducible bugs **introduced or directly triggered by the reviewed change** on normal usage or realistic failure paths (standard user flows, common async/concurrency, disk/network errors, contract drift, realistic boundary inputs) that cause: wrong financial/core data, data loss/corruption, auth/permission bypass or secret leak, crash/broken primary flow, unintended high-cost model/external action, or build/test/release failure — MUST include exact trigger/reproduction path.
- **Advisory [P2] (non-blocking — report freely for rigor, but never escalate to P1/BLOCK)** for: (a) edge-case hardening or theoretical issues requiring stacked unlikely preconditions (e.g., two unrefreshed panels concurrently editing different fields of the same scope in a local single-user tool, manually tampered local state files, sub-millisecond cross-process races, or speculative hardening with no realistic main-path trigger), and (b) **pre-existing historical edge cases already present on `HEAD` / merge-base and not introduced by this change** (report as `P2` note, never `BLOCK`).
For each finding include:
1. File path + line range / symbol
2. Exact root cause and concrete trigger / reproduction condition
3. Minimal recommended fix
End with an explicit verdict line: `SIGN-OFF: PASS (0 P0, 0 P1)` or `SIGN-OFF: BLOCK (<N> P0, <M> P1)`.
```

## 4. Post-Review Closed Loop (Mandatory)

1. **Verify every finding first (Antigravity)**:
   Read the actual source code for each reported item and classify it into:
   - **Confirmed Real Bug** — reproducible in source/runtime; fix if edits are authorized (if the user requested a read-only review only, present the verified findings and wait for approval before modifying files).
   - **External / Environment Dependency** — e.g., missing signing cert or external service; report clearly, do not fake a fix.
   - **False Positive / Over-Defensive** — discard and note briefly if helpful.
2. **Fix with clear ownership & zero file overlap when edits are authorized (per [roles.md](./roles.md))**:
   - Under **`standard`**, prefer delegating **backend, script, parser, state-machine, and logic-level review fixes** to Codex (via a scoped fix turn or `--mode resume` on the implementation session) while Antigravity owns frontend visual/CSS/copy fixes (or trivial 1–5 line typos) with strictly disjoint file lists if editing concurrently.
   - Under **`swapped`**, delegate substantial **frontend/UI/visual review fixes** to Codex (`--stage frontend`), while Antigravity owns backend/logic fixes and verifies rendered UI on the host. **Small-fix exemption (aligned with `standard`)**: for explicit, well-scoped review fixes (e.g., `<=30` lines of straightforward state/logic cleanup or a single clear condition fix), Antigravity may close them directly without paying a full Codex round-trip; if delegating targeted small fixes (`<=3` files or an explicit checklist) to Codex, prefer a **fresh short-prompt `--mode exec --stage frontend --cwd "<cwd_from_round_1>" --effort medium`** (preserving any Round 1 `--worktree` path) instead of resuming a bloated `>150k`-token implementation thread.
   - Under **`supervisor`** ([backend.md §4](./backend.md#4-supervisor-mode-quota-saving-full-delegation)), continue delegating all code, copy, and UI fixes to Codex (asking the user before making any direct CSS tweak).
   - Under **`codex-lead`**, Antigravity implements all confirmed fixes directly, then runs a fresh read-only Codex re-check.
   - In all modes, Antigravity inspects the resulting `git diff` and runs real build/test (and visual QA when UI changed) before sign-off.
3. **Ratchet confirmed bugs into mechanical guards**:
   When fixing a confirmed bug or user-corrected mistake, block the entire bug class in the same change by priority:
   1. **Mechanical check** (type constraint, lint rule, or 1 focused guard test with an actionable error message)
   2. **Structural constraint** (make invalid usage unrepresentable via API/module boundaries)
   3. **Prose rule** (only when mechanical prevention is genuinely impossible)
4. **Two-speed review cadence, fresh-session pre-commit sign-off & 2-round convergence cap**:
   - Close out with real build, affected tests, and live UI/runtime checks.
   - **Fast iterative UI / local presentation cadence (deferred batch sign-off)**: Applies **only** during multi-turn iterative polish of L0 changes (strictly as defined in Section 1: zero logic, state, contract, or build impact) or strictly local frontend presentation/interaction tweaks with **zero** impact on frontend business rules/pricing/domain state transitions, backend/API, persistence, concurrency/revision consistency, auth/permissions, cross-layer contracts, or build/release/migration scripts. Do **not** stall every turn waiting on Codex — verify locally (affected tests/build + live visual QA), report back immediately noting that Codex sign-off is deferred, and run **one** consolidated fresh read-only sign-off before phase closeout or proposing `git commit`/`git push` (batches that remain strictly within Section 1's L0 definition keep the L0 exemption).
   - **Immediate gate (all other non-L0 edits)**: Any non-L0 change outside the deferred iterative UI/presentation bucket above — including frontend business rules/calculations/domain state transitions, backend/API, data writes/persistence, concurrency/revision/lock consistency, auth/permissions, cross-layer contracts, build/release/migration scripts, and standalone single-turn non-L0 edits (even when fixed incidentally inside a UI polish thread) — requires a fresh read-only Codex sign-off **immediately** after local verification before reporting ready or stacking further dependent edits.
   - **Pre-commit / pre-push snapshot binding (mandatory for all non-L0 edits)**: Before proposing `git commit` or `git push` for any non-L0 change (including deferred local frontend batches or already-committed local commits awaiting push), confirm a **fresh read-only Codex sign-off (`0 P0/P1`)** bound to the **exact target snapshot** — i.e., the staged/to-be-committed diff verified free of unstaged drift for `git commit`, or the exact commit range (`<upstream>..HEAD`) for `git push` (never self-review inside the same implementation `session_id`; if staged files, working tree targets, or local commits change after `PASS`, re-sign before proposing commit/push).
   - **Two-round convergence protocol (rigorous without infinite nitpicking)**:
     - **Round 1 (Full Audit)**: Audit the full bound review target (the staged/to-be-committed diff verified free of unstaged drift, or the exact `<upstream>..HEAD` commit range for a push) thoroughly under the realism bar above — report everything found, but reserve `P0/P1` strictly for realistic-path blockers and classify stacked-precondition corner cases as non-blocking `P2`.
     - **Round 2 (Convergence Re-Check)**: Always run in a **fresh read-only session**, downgraded to **`--effort high`** by default (`--effort medium` for tiny 1–2 file fixes), scoped strictly to (a) verifying that Round 1's `P0/P1` items are closed and (b) catching **newly introduced regressions** or undeniable `P0` failures (crash, data loss, security, build/test failure). Do not mine untouched code or deeper theoretical corner cases for new `P1`s, and **never escalate a pre-existing issue confirmed to already exist on `HEAD` / merge-base (not introduced by this change) into a new `P1`/`BLOCK`** — record it as a non-blocking `P2` note instead.
   - **Hard cap: max 2 review rounds.** If round 2 still leaves unresolved `P0/P1` blockers, stop immediately — Antigravity verifies the real-world trigger and blast radius in source and presents the concrete trade-off to the user so they decide whether to keep fixing or—only when verified evidence confirms a stacked-precondition corner case rather than a real blocker—reclassify it as `P2`, never silently looping or bypassing the gate.
