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

1. **Strictly read-only & canonical formal sign-off path** *(sole zero-code-edit exception: §3c Mode A live visual walkthrough below)*:
   - **Formal milestone / pre-commit sign-off MUST use `--mode exec --stage review --sandbox read-only`** with explicit scope, `--milestone <id>`, `--review-round <1|2>`, and the R1 or R2 template below (omit `--model`/`--effort` for fields already covered by Monitor presets). `run_codex.sh` tracks completed review rounds per `(project, milestone)`, mechanically rejects Round 3+ attempts, and parses both `SIGN-OFF:` and `ARCHITECTURE:` verdicts into run state.
   - Built-in `--mode review --review-flag <flag>` (`--uncommitted` / `--base <branch>` / `--commit <sha>`) forbids `--prompt` in Codex CLI, so it **cannot** carry the Structural Veto or R2 convergence criteria — reserve it for quick auxiliary diff scans only (still pass a natural-language `--label`).
2. **State the tier in progress updates**: Tell the user which model and reasoning tier is running (e.g., `L2 read-only review: gpt-6.3-astra + xhigh`).
3. **Never let the reviewer edit files**: Findings come back as a structured report first; edits happen only after Antigravity verifies each item in real source code.

## 3. Review Prompt Templates (Round 1 Full Audit vs. Round 2 Convergence)

Tailor focus areas to the diff, write `--label` and the prompt in the user's active conversation language, and **always use the dedicated Round 2 template on re-checks** so fresh sessions never restart a full deep-dive.

### 3a. Round 1 Template (Full Functional + Structural Audit)

```text
Perform a strict READ-ONLY Round 1 audit of the current changes (do NOT modify any files).

FOCUS AREAS (FUNCTIONAL & CONTRACT):
- Real, reproducible functional bugs, logic flaws, and unhandled failure paths
- Cross-layer contract drift (frontend/backend/API/IPC/schema compatibility)
- Async/state race conditions, stale closures, leaked credentials or resources
- Security, auth/permission boundaries, persistence/migrations, and build/release scripts
- Regressions or unintended side effects introduced by recent edits

STRUCTURAL HEALTH VETO (R1 ONLY — SEPARATE `ARCHITECTURE: BLOCK` VERDICT, CONCRETE CODE EVIDENCE REQUIRED):
Flag a structural veto ONLY for issues introduced or materially worsened by the reviewed change (never demand whole-file rewrites for a small localized fix in a legacy oversized file, and never block on vague "could be cleaner" advice):
1. Newly introduced or expanded circular dependencies (cite exact import cycle edges)
2. Write side effects mixed into a read-only projection, OR duplicate domain state/rule derivation across layers (cite both exact locations/symbols)
3. Newly runaway oversized source/style files (>800 lines hard cap, or exceeding an explicit agreed boundary contract), continued structural bloat on an already oversized file, or line-golfing/compression used to dodge size limits (cite file path & line delta; files in the 500–800 line band trigger a cohesion check — allow cohesive single-responsibility modules without forcing `part1`/`part2` fragmentation, and block only when mixed responsibilities or duplicate derivation are evidenced)
4. Superseded parallel legacy branches/dead shells left behind alongside the replacement path (cite both paths)

EXECUTION DISCIPLINE (FAST & HIGH-SIGNAL):
- Ground your audit in careful static source reading plus existing targeted unit tests / typechecks.
- Only run a minimal targeted verification command for genuinely ambiguous concurrency/auth edge cases — do NOT write large ad-hoc in-memory test harnesses or mock frameworks inside the read-only sandbox.

NOISE SUPPRESSION (STRICT — NEVER SUPPRESS STRUCTURAL VETO ITEMS ABOVE):
- Do NOT report style nitpicks, formatting preferences, or ungrounded "nice-to-have" refactors outside the 4 Structural Health Veto rules above.
- Do NOT ask for redundant internal null-checks or defensive wrappers that violate single-boundary validation.

OUTPUT FORMAT (keep functional blockers and structural vetoes on separate tracks; write findings and summaries in the user's conversation language in plain natural prose, keeping file paths, symbols, commands, and verdict lines verbatim):
- **Functional Blocker [P0/P1] (blocks `SIGN-OFF`)**: Concrete, reproducible bugs **introduced or directly triggered by the reviewed change** on normal usage or realistic failure paths that cause wrong core/financial data, data loss/corruption, auth/permission bypass or secret leak, crash/broken primary flow, unintended high-cost external action, or build/test/release failure — MUST include exact trigger/reproduction path.
- **Structural Veto [ARCH-BLOCK] (blocks `ARCHITECTURE`)**: Concrete violations of the 4 Structural Health Veto rules above, each citing exact file paths, symbols/cycle edges, and minimal structural remedy (split / delete superseded path / restore boundary).
- **Advisory [P2] (non-blocking — never escalate to P1 or BLOCK)**: (a) edge-case hardening or theoretical issues requiring stacked unlikely preconditions (e.g., two unrefreshed panels concurrently editing different fields of the same scope in a local single-user tool, manually tampered local state files, sub-millisecond cross-process races), and (b) **pre-existing historical issues already present on `HEAD` / merge-base and not introduced or worsened by this change**.
For each finding include:
1. File path + line range / symbol
2. Exact root cause and concrete trigger / structural evidence
3. Minimal recommended fix
End with BOTH explicit verdict lines verbatim:
`SIGN-OFF: PASS (0 P0, 0 P1)` or `SIGN-OFF: BLOCK (<N> P0, <M> P1)`
`ARCHITECTURE: PASS` or `ARCHITECTURE: BLOCK (<K> structural violations)`
```

### 3b. Round 2 Template (Final Convergence Re-Check — `ROUND 2 OF 2`)

```text
ROUND 2 OF 2 (FINAL CONVERGENCE RE-CHECK — STRICT READ-ONLY, DO NOT MODIFY FILES).

PREVIOUS ROUND 1 BLOCKERS TO VERIFY:
<paste verified R1 functional P0/P1 and structural ARCH-BLOCK list>

SCOPE (STRICT):
1. Verify each listed Round 1 functional blocker and structural veto is cleanly closed in the current snapshot.
2. Catch ONLY newly introduced regressions, undeniable P0 failures (crash, data loss, security, build/test failure), or newly introduced structural violations (new cycle edge, newly oversized/compressed file) caused by the Round 1 fix.
3. Do NOT mine untouched code, do NOT introduce new speculative P1s or fresh architectural debates, and NEVER escalate pre-existing issues on merge-base into BLOCK.

End with BOTH explicit verdict lines verbatim:
`SIGN-OFF: PASS (0 P0, 0 P1)` or `SIGN-OFF: BLOCK (<N> P0, <M> P1)`
`ARCHITECTURE: PASS` or `ARCHITECTURE: BLOCK (<K> structural violations)`
```

### 3c. Visual Design Director Critique (Explicit-Only, Zero Code Edits)

**Trigger policy (STRICT — NEVER auto-trigger)**: Run this track **ONLY** when the user explicitly requests a Design Director visual critique (e.g., *"让小柯审下视觉"*, *"让小柯自己去看看页面"*, *"让小柯当设计总监看看"*, *"你当设计总监审一下"*, *"派干净子代理当设计总监看看"*, *"design director critique"*). Never trigger on ordinary UI/design questions, and never run automatically after routine UI edits.

- **Selectable Design Director role & precedence (strictly explicit-only — never auto-triggered)**:
  When the user explicitly requests a Design Director visual critique, resolve the reviewer in this exact order:
  1. **Explicit role named in the current turn** (*highest priority* — even under `solo`, explicitly naming Codex / 小柯 acts as a one-turn override using `--role standard` or another non-`solo` profile without altering disk config).
  2. **`solo` zero-Codex constraint**: If the active profile is `solo` and the user did NOT explicitly name Codex in this turn, default to a **fresh zero-context `self` subagent** (even if the saved global preference is `codex`, and note the `solo` fallback briefly).
  3. **Saved global preference (`ui-prefs.json`)**: If unnamed, read via `<skill_dir>/scripts/run_codex.sh --get-design-director` (`auto | codex | antigravity | subagent`, editable in Codex Monitor's Roles sheet).
  4. **`auto` fallback**: Pick whichever side did NOT write the UI (Codex after Antigravity UI edits; Antigravity after Codex UI edits; fresh zero-context `self` subagent when mixed/unclear or under `solo`).
  - **Codex / 小柯** (*"让小柯审下视觉" / "让小柯自己去看看页面" / "让小柯当设计总监看看"* — best after Antigravity edits UI): Dispatch a fresh Codex session via `--mode exec --stage review` (**omitting `--milestone`** so it never consumes the code review 2-round cap; omit `--model`/`--effort` for fields covered by Monitor `review` presets, otherwise pass `--effort xhigh`; pass `--role standard` only when overriding an active `solo` profile for an explicit one-turn request).
  - **Antigravity / 小安** (*"你当设计总监审一下"* — best after Codex edits UI under `swapped`/`supervisor`): Antigravity personally runs the same zero-code-edit two-pass walkthrough + Portfolio Test below (live via browser/desktop preview when available, or screenshots when offline), writing any temporary screenshots only under `/tmp` or `$TMPDIR`.
  - **Fresh zero-context `self` subagent** (*"派干净子代理当设计总监看看"*, or unnamed critiques under `solo`): Invoke a fresh `self` subagent with the prompt below so it shares none of the author's conversation history. Strictly forbid creating, modifying, or deleting any repository file or user data (temporary screenshots only under `/tmp` or `$TMPDIR`), and compare both `git status --short` and `git diff` (e.g., diff hash) before and after to confirm zero edits (including already-dirty tracked files) or untracked files.
- **Two inspection modes (Live Walkthrough first, Screenshot fallback)**:
  - **Mode A — Live Autonomous Walkthrough *(preferred whenever a local dev server, preview URL, or running app is available)***: Let the chosen Design Director open the live URL / `ego-browser` / local preview itself, click through states, hover, scroll, toggle light/dark, open/collapse panels, and capture its own close-up views — breaking the author's screenshot-selection blind spot and catching real interaction/motion feel. When dispatching **Codex**, pass `--sandbox danger-full-access` **solely** for live browsing (`view_image` on `/tmp` or `$TMPDIR` captures). In **all** roles, the prompt MUST strictly forbid creating, modifying, or deleting any file inside the repository or user data (**write any temporary screenshots only to `/tmp` or `$TMPDIR`**), and Antigravity MUST compare both `git status --short` and `git diff` (e.g., diff hash) before and after to confirm zero changes (including already-dirty tracked files) or untracked files.
  - **Mode B — Screenshot Fallback *(static covers, posters, exported images, or offline builds with no live server)***: Pass 3–10 fresh orthogonal screenshot paths (for **Codex**, keep `--sandbox read-only` and inspect via `view_image`).
- **Bounded to 1 round**: Present verified Must-Fix and High-Leverage Polish findings to the user (or execute 1 consolidated polish pass + live re-check when authorized) — never loop across repeated subjective taste rounds.

```text
Perform a strict ZERO-CODE-EDIT live visual & interaction design critique as a Principal Product & Visual Design Director at a world-class consumer software studio (do NOT create, modify, or delete any file inside the repository or user data; save any temporary screenshots ONLY under /tmp or $TMPDIR). Write in the user's conversation language in plain natural prose; do NOT flatter, do NOT invent nitpicks just to look busy, and do NOT preserve weak design merely because time was already spent building it.

PROJECT & VISUAL ANCHOR:
- Repository & design contract: <repo_path> (read active DESIGN.md / design system first to preserve the product's visual identity; if the user explicitly rejected the existing visual direction for a fresh rethink, state that explicitly and do NOT anchor to superseded design rules)
- Scope under review: <1-sentence summary of UI changed and any intentionally untouched/parallel areas>
- Live entry to inspect autonomously (preferred): <local URL / ego-browser / running app endpoint + key routes/states to explore>
- Optional reference screenshots (starting hints only — do NOT limit yourself to them): <paths if any, or "None — inspect live">

INSPECTION DISCIPLINE (EXPERIENCE IT LIVE FIRST, SOURCE SECOND):
1. Pass 1 (First-time discerning user — live 3-second gut check & real interaction): Open the live page yourself (or inspect every provided screenshot via `view_image` / `read_file` in offline mode). Navigate, hover, scroll, expand/collapse, toggle light/dark, and trigger empty/error states as a demanding first-time user. Judge overall calm, restraint, focal clarity, tactile feel, and any immediate "engineering/admin-panel/patched-together" impression.
2. Pass 2 (Design Director deep dive across states + close-up captures + relevant CSS/TSX): Capture your own close-up views of suspicious regions (`view_image` / `read_file`) and check styles only after observing the rendered product:
   - Subtraction & restraint: Which borders, nested boxes, duplicate labels, heavy dividers, or visual noise should be removed or softened to immediately elevate craft?
   - Hierarchy, typography & breathing room: Check scale/weight/ink contrast, CJK/Latin rhythm, spacing balance, alignment rails, and dark-mode surface depth.
   - Interaction feel & micro-details: Hover/press/transition polish, scroll/resize behavior, interactive affordance vs. static labels, icon optical weight, badges, banners, and failure/empty states.
   - Unseen blind spots: Explore corners the author may have overlooked; if a layout or interaction idea itself caps visual quality, propose a cleaner rethink boldly.

AESTHETIC BAR:
- Benchmark against world-class consumer software craft (Apple native, Linear, Things, editorial-grade desktop tools) WITHOUT copying other brands or flattening the product's established identity.
- Never equate "premium" with extra shadows, gradients, glassmorphism, or decorative chrome; real polish comes from clear hierarchy, disciplined subtraction, tactile coherence, and intentional details.

PORTFOLIO TEST (ANSWER BEFORE WRITING FINDINGS):
1. If this interface represented the product to the world long-term, would I sign my name under it?
2. Placed in a top design studio's portfolio, which 2–3 details immediately look immature?
3. Would a brand-new user understand, trust, and quietly admire the craft within 3 seconds?

OUTPUT FORMAT (3–6 highest-leverage observations only; each item MUST cite exact route/state/screenshot + region + why it looks cheap/immature + concrete elevation fix; no vague adjectives):
1. Honest overall assessment & strongest visual assets worth keeping
2. Must-Fix (immediately cheapens craft, breaks trust, or feels janky/cluttered)
3. High-Leverage Polish (moves the screen from 85 to 95 via subtraction, hierarchy, or interaction detail)
4. Optional Rethink (only if an underlying layout/interaction concept limits the ceiling)
End with ONE explicit non-blocking design verdict line verbatim:
`DESIGN-CRITIQUE: READY` or `DESIGN-CRITIQUE: POLISH (<N> must-fix, <M> polish)` or `DESIGN-CRITIQUE: RETHINK`
```

## 4. Post-Review Closed Loop (Mandatory)

1. **Verify every finding first (Antigravity)**:
   Read the actual source code for each reported item and classify it into:
   - **Confirmed Real Bug** — reproducible in source/runtime; fix if edits are authorized (if the user requested a read-only review only, present the verified findings and wait for approval before modifying files).
   - **Confirmed Structural Veto** — verified circular edge, projection/layer boundary violation, newly oversized/compressed file, or leftover superseded branch; resolve via structural split or Delete-First replacement (see `craft-architecture`) rather than layering another patch onto an oversized file.
   - **External / Environment Dependency** — e.g., missing signing cert or external service; report clearly, do not fake a fix.
   - **False Positive / Over-Defensive** — discard and note briefly if helpful.
2. **Fix with clear ownership & zero file overlap when edits are authorized (per [roles.md](./roles.md))**:
   - Under **`standard`**, prefer delegating **backend, script, parser, state-machine, and logic-level review fixes** to Codex (via a scoped fix turn or `--mode resume` on the implementation session) while Antigravity owns frontend visual/CSS/copy fixes (or trivial 1–5 line typos) with strictly disjoint file lists if editing concurrently.
   - Under **`swapped`**, delegate substantial **frontend/UI/visual review fixes** to Codex (`--stage frontend`), while Antigravity owns backend/logic fixes and verifies rendered UI on the host. **Small-fix exemption (aligned with `standard`)**: for explicit, well-scoped review fixes (e.g., `<=30` lines of straightforward state/logic cleanup or a single clear condition fix), Antigravity may close them directly without paying a full Codex round-trip; if delegating targeted small fixes (`<=3` files or an explicit checklist) to Codex, prefer a **fresh short-prompt `--mode exec --stage frontend --cwd "<cwd_from_round_1>" --effort medium`** (preserving any Round 1 `--worktree` path) instead of resuming a bloated `>150k`-token implementation thread.
   - Under **`supervisor`** ([backend.md §4](./backend.md#4-supervisor-mode-quota-saving-full-delegation)), continue delegating all code, copy, and UI fixes to Codex (asking the user before making any direct CSS tweak).
   - Under **`codex-lead`**, Antigravity implements all confirmed fixes directly, then runs a fresh read-only Codex re-check.
   - Under **`solo`**, Antigravity implements all confirmed fixes directly, then runs a fresh zero-context read-only subagent re-check per [roles.md §1a](./roles.md#1a-solo-execution-matrix-zero-codex-calls).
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
   - **Pre-commit / pre-push snapshot binding (mandatory for all non-L0 edits)**: Before proposing `git commit` or `git push` for any non-L0 change (including deferred local frontend batches or already-committed local commits awaiting push), confirm a **fresh read-only Codex sign-off (`SIGN-OFF: PASS` AND `ARCHITECTURE: PASS`)** bound to the **exact target snapshot** — i.e., the staged/to-be-committed diff verified free of unstaged drift for `git commit`, or the exact commit range (`<upstream>..HEAD`) for `git push` (never self-review inside the same implementation `session_id`; if staged files, working tree targets, or local commits change after `PASS`, re-sign before proposing commit/push).
   - **Two-round convergence protocol (mechanically enforced via `--milestone` + `--review-round`)**:
     - **Round 1 (Full Audit)**: Pass `--milestone <id> --review-round 1` with Template 3a. Audit the full bound target for both functional blockers (`SIGN-OFF`) and concrete structural vetoes (`ARCHITECTURE`).
     - **Round 2 (Convergence Re-Check)**: Always run in a **fresh read-only session** with `--milestone <id> --review-round 2` and Template 3b, downgraded to **`--effort high`** by default (`--effort medium` for tiny 1–2 file fixes). Focus strictly on closing Round 1 blockers/vetoes and catching newly introduced regressions.
   - **Hard cap: max 2 review rounds (mechanically blocked at Round 3).** `run_codex.sh` refuses to launch a 3rd review on the same `(project, milestone)` even if files changed — never evade the cap by renaming the milestone or layering more patches onto an oversized file. If Round 2 still leaves `SIGN-OFF: BLOCK` or `ARCHITECTURE: BLOCK`, stop immediately, verify real impact in source, and present the concrete decision to the user (Delete-First rewrite / split / explicit exemption / reclassify stacked corner case to `P2`).
