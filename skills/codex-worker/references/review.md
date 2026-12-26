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
   - **Formal milestone / pre-commit sign-off MUST use `--mode exec --stage review --sandbox read-only`** with explicit scope, `--milestone <id>`, `--review-round <1|2>`, and the open-ended R1 or R2 template below (omit `--model`/`--effort` for fields already covered by Monitor presets). `run_codex.sh` tracks completed review rounds per `(project, milestone)`, mechanically rejects Round 3+ attempts, and parses both `SIGN-OFF:` and `ARCHITECTURE:` verdicts into run state.
   - Built-in `--mode review --review-flag <flag>` (`--uncommitted` / `--base <branch>` / `--commit <sha>`) forbids `--prompt` in Codex CLI, so it **cannot** carry custom review instructions or both machine-parsed verdict lines (`SIGN-OFF:` / `ARCHITECTURE:`) — reserve it for quick auxiliary diff scans only (still pass a natural-language `--label`).
2. **Unfiltered second-brain input on Round 1 (zero steering or pre-censorship)**: For **Round 1** audits, pass ONLY the objective target scope, factual goal context, and read-only boundary. Never inject author rationalizations, preferred conclusions, prescriptive "focus only on X" checklists, or "do not review Y" bans — let the reviewer inspect freely with an independent mind, and handle low-probability edge cases or subjective taste in **post-review adjudication (§4.1)** rather than blindfolding the reviewer upfront. *(By design, **Round 2 / Template 3b** narrows to verifying confirmed Round 1 fixes and catching regressions.)*
3. **State the tier in progress updates**: Tell the user which model and reasoning tier is running (e.g., `L2 read-only review: gpt-6.3-astra + xhigh`).
4. **Never let the reviewer edit files**: Findings come back as a structured report first; edits happen only after Antigravity verifies each item in real source code.
5. **Cross-Vendor Parallel R1 Subagent Audit (Codex-authored profiles — parallel in R1, never serially after `PASS`)**:
   - **Why**: Prevent same-vendor blind spots when a fresh Codex session reviews code that Codex itself wrote, without breaking `run_codex.sh`'s snapshot-bound 2-round gate.
   - **Trigger matrix (host-enforced, non-L0 formal Round 1 only; L0 skip still skips both)**:
     - **`supervisor`** *(default on)*: Every non-L0 formal Round 1 sign-off.
     - **`swapped`** *(default on when Codex-authored code is in scope)*: Every non-L0 formal Round 1 sign-off whose diff includes Codex-authored modules (e.g., `--stage frontend` work); skip when the diff is strictly Antigravity-authored backend code (already cross-vendor).
     - **`standard`** *(optional / on-demand)*: Off by default to keep routine turns lean; optionally enable on high-risk L2/L3 or large milestones whose diff is almost entirely Codex-authored (or when explicitly requested by the user).
     - **`codex-lead` / `solo`**: Not applicable (`codex-lead` is already 100% cross-vendor Antigravity-authored → Codex-reviewed; `solo` already uses fresh read-only subagent review per [roles.md §1a](./roles.md#1a-solo-execution-matrix-zero-codex-calls)).
   - **Execution protocol**:
     - **Parallel blind R1**: Launch fresh read-only Codex R1 (`--mode exec --stage review --sandbox read-only --milestone <id> --review-round 1`) and **1 fresh zero-context read-only `research` subagent** concurrently in the same step. Give the subagent the exact same unfiltered **Template 3a** prompt (objective scope, changed file list/diff range, and factual goal only — zero cross-anchoring, never pass Codex's progress/findings or author rationalizations).
     - **Unified R1 adjudication (§4.1)**: Wait for both reports, merge and deduplicate findings, and verify every functional `P0/P1` and structural `ARCH-BLOCK` from **either** reviewer against real source code. Apply the same declined-blocker disclosure and zero-code-change exit rule to both sides; if both return `SIGN-OFF: PASS` + `ARCHITECTURE: PASS`, close out immediately with no Round 2.
     - **Conditional R2 convergence (never tacked on after `PASS`)**: After fixing all confirmed items in one consolidated pass and running host tests/visual QA, always run Codex `--milestone <id> --review-round 2` (Template 3b covering the merged confirmed R1 fix list) to satisfy snapshot binding. Do **not** re-run the subagent in R2 by default; launch 1 lightweight parallel **Template 3b** `research` subagent re-check **only** when the R1 subagent surfaced confirmed `P0/P1` or `ARCH-BLOCK` findings that Codex R1 missed (scoped strictly to verifying those fixes and catching regressions — never run a 3rd Codex or parallel dual-review round; if either R2 reviewer still leaves confirmed localized defects that are fixed and verified, hand off to §4.4's Post-Cap Fresh Subagent Closeout).
     - **Graceful degradation**: If the host cannot spawn a read-only `research` subagent, record honestly that the parallel cross-vendor subagent pass was `NOT EXECUTED` and proceed with Codex sign-off.

## 3. Review Prompt Templates (Round 1 Unfiltered Audit vs. Round 2 Convergence)

Write `--label` and the prompt in the user's active conversation language, keep Round 1 completely open-ended and free of coordinator bias, and **always use the dedicated Round 2 template on re-checks** so fresh sessions converge cleanly.

### 3a. Round 1 Template (Unfiltered Independent Audit)

```text
Act as a Distinguished Engineer & Principal Architect at a world-class software engineering organization. Perform a strict READ-ONLY Round 1 independent review of the target changes (do NOT modify any files).

REVIEW TARGET & OBJECTIVE CONTEXT:
- Scope: <uncommitted changes / staged snapshot / commit range>
- Objective goal: <1–2 factual sentences on what this change aims to achieve — no author rationalizations, steering hints, or preferred conclusions>

INDEPENDENT JUDGMENT (UNFILTERED SECOND BRAIN):
- Audit the real codebase and changes with your own independent judgment — ask yourself honestly: if this change shipped under my signature as a flagship product, what would genuinely fail, corrode the architecture, or fall below a world-class engineering bar? No fixed checklist is imposed and no topic is placed off-limits: report whatever genuinely matters — functional, logic, concurrency, security, or contract bugs; structural or architectural rot (e.g., circular dependencies, broken layer boundaries, mixed-responsibility file bloat, artificial line-golfing/nested-ternary compression or shallow fragmentation done just to duck a line limit, unjustified `craft-exempt: large-file` tags, leftover superseded branches); UX/error leaks; or hollow tests.
- Ground every finding in careful static source reading plus existing targeted tests/checks (do NOT build large ad-hoc test harnesses or mock frameworks inside the read-only sandbox).
- Separate your findings clearly into three buckets (include file path + line/symbol, root cause, concrete trigger or structural evidence, and minimal remedy for each):
  - **Functional Blocker [P0/P1] (blocks `SIGN-OFF`)**: Real, reproducible defects introduced or directly triggered by this change that break correctness, data integrity, security, primary UX, or builds/tests.
  - **Structural Blocker [ARCH-BLOCK] (blocks `ARCHITECTURE`)**: Concrete structural/architectural damage introduced or materially worsened by this change (judge by responsibility cohesion rather than raw line count — never demand splitting a genuinely cohesive single-responsibility file or rewriting a legacy file for a tiny localized edit, and do challenge artificial line-golfing or rubber-stamped `craft-exempt: large-file` tags on genuinely tangled files).
  - **Advisory [P2] (non-blocking)**: Worth noting without blocking — optional polish, pre-existing `HEAD` issues not worsened here, or low-probability theoretical corner cases.

Write in the user's conversation language in plain natural prose, keeping file paths, symbols, commands, and both final verdict lines verbatim:
`SIGN-OFF: PASS (0 P0, 0 P1)` or `SIGN-OFF: BLOCK (<N> P0, <M> P1)`
`ARCHITECTURE: PASS` or `ARCHITECTURE: BLOCK (<K> structural violations)`
```

### 3b. Round 2 Template (Final Convergence Re-Check — `ROUND 2 OF 2`)

```text
ROUND 2 OF 2 (FINAL CONVERGENCE RE-CHECK — STRICT READ-ONLY, DO NOT MODIFY FILES).

CONFIRMED ROUND 1 ITEMS TO VERIFY (plus any disputed R1 blocker explicitly submitted with objective source counter-evidence; never run an empty-list R2 just to force PASS):
<paste verified R1 functional P0/P1 and structural ARCH-BLOCK list>

SCOPE:
1. Verify each listed Round 1 blocker is cleanly resolved in the current snapshot.
2. Flag any real regression, undeniable P0 failure, or new structural damage introduced by the Round 1 fix — without re-opening unrelated untouched code or escalating pre-existing merge-base issues into BLOCK.

Write in the user's conversation language in plain natural prose, ending with BOTH verdict lines verbatim:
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

1. **Verify every finding & adjudicate independently (Antigravity)**:
   Because Round 1 intentionally avoids pre-censoring the reviewer, Antigravity owns post-review judgment — read the actual source code and weigh real-world impact for each reported item (merging and deduplicating findings from both Codex and the parallel `research` subagent whenever §2.5 applies), then classify it transparently into:
   - **Confirmed Real Bug** — reproducible in source/runtime; fix if edits are authorized (if the user requested a read-only review only, present the verified findings and wait for approval before modifying files).
   - **Confirmed Structural Blocker** — verified circular dependency, broken layer boundary, runaway file bloat, or leftover superseded branch; resolve via structural split or Delete-First replacement (see `craft-architecture`) rather than layering another patch onto an oversized file.
   - **External / Environment Dependency** — e.g., missing signing cert or external service; report clearly, do not fake a fix.
   - **Declined / Low-Probability Edge Case or Over-Defensive** — unrealistic stacked preconditions, redundant internal guards, subjective taste, or locally plausible hardening whose complexity outweighs its real-world risk; explicitly decline with source evidence and rationale instead of layering defensive patches just to appease the reviewer. **Mandatory transparency**: whenever Antigravity declines any `BLOCK` item (`SIGN-OFF` or `ARCHITECTURE`, from R1, R2, or a post-cap subagent closeout — whether from Codex or a `research` subagent), Antigravity MUST disclose that declined blocker and its source evidence to the user in the final report and before proposing commit/push — never silently wash a `BLOCK` into a clean-looking `PASS`.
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
   - **Pre-commit / pre-push snapshot binding (mandatory for all non-L0 edits)**: Before proposing `git commit` or `git push` for any non-L0 change (including deferred local frontend batches or already-committed local commits awaiting push), confirm a **fresh read-only sign-off (`SIGN-OFF: PASS` AND `ARCHITECTURE: PASS`)** bound to the **exact target snapshot** — i.e., the staged/to-be-committed diff verified free of unstaged drift for `git commit`, or the exact commit range (`<upstream>..HEAD`) for `git push`. Normally this is a fresh read-only Codex sign-off (never self-review inside the same implementation `session_id`; whenever §2.5 applies, also confirm the parallel `research` subagent reached `PASS` or any declined/unresolved subagent blocker has been explicitly adjudicated by the user); if Round 2 (Codex R2 and/or any §2.5 parallel R2 subagent, once Codex's 2-round mechanical cap is exhausted) still leaves confirmed localized defects that are fixed and verified, a **Post-Cap Fresh Subagent Closeout** (`SIGN-OFF: PASS` + `ARCHITECTURE: PASS` per below) satisfies final-snapshot sign-off with full chain disclosure. If staged files, working tree targets, or local commits change after `PASS`, re-sign before proposing commit/push.
   - **Two-round convergence protocol (mechanically enforced via `--milestone` + `--review-round`)**:
     - **Round 1 (Unfiltered Audit)**: Pass `--milestone <id> --review-round 1` with Template 3a (objective scope + goal only, zero steering or off-limits bans) so the reviewer surfaces any genuine functional (`SIGN-OFF`) or structural (`ARCHITECTURE`) issue freely. Under `supervisor` (all non-L0 formal R1) and `swapped` (when R1 covers Codex-authored code), launch **1 fresh zero-context read-only `research` subagent** with the same Template 3a **in parallel** per §2.5 to preserve true cross-vendor audit coverage (optional on-demand for `standard` diffs almost entirely authored by Codex).
     - **Declined-blocker exit & Round 2 (Convergence Re-Check)**:
       - If **every** Round 1 `BLOCK` item (across Codex and any §2.5 parallel subagent) is declined under §4.1 (zero code changes made), **do NOT run an empty-list Round 2 to manufacture `PASS`** — stop immediately and present Round 1's report(s) alongside your verified source counter-evidence so the user can adjudicate or waive (only invoke Codex Round 2 if a genuine technical dispute on a Codex blocker warrants a second check with objective counter-evidence, and still disclose it to the user; if the sole declined blocker came from a §2.5 parallel subagent while Codex already returned `PASS`, present it directly to the user rather than invoking Round 2 against an already-passing Codex).
       - If Round 1 fixes are made, always run **Round 2** in a **fresh read-only session** with `--milestone <id> --review-round 2` and Template 3b (covering the merged confirmed R1 fix list), downgraded to **`--effort high`** by default (`--effort medium` for tiny 1–2 file fixes), focusing strictly on verifying confirmed Round 1 fixes and catching newly introduced regressions. Re-run the `research` subagent in parallel with Template 3b (scoped strictly to verifying the subagent-surfaced fixes and catching regressions) **only** when the R1 subagent surfaced confirmed `P0/P1` or `ARCH-BLOCK` items that Codex R1 missed (never tack a serial subagent review onto the end after Codex already returned `PASS`). If any Round 1 `BLOCK` item was declined alongside fixed items, still disclose every declined blocker and its rationale to the user even after Round 2 returns `PASS`.
   - **Hard cap: max 2 Codex review rounds (mechanically blocked at Round 3) + Post-Cap Fresh Subagent Closeout.** `run_codex.sh` refuses to launch a 3rd Codex review on the same `(project, milestone)` even if files changed — never evade the cap by renaming the milestone or layering more patches onto an oversized file. Once Codex's 2-round quota for that milestone is exhausted, if Round 2 (merging and deduplicating findings from Codex R2 and any parallel §2.5 R2 subagent per §4.1) still leaves `SIGN-OFF: BLOCK` or `ARCHITECTURE: BLOCK`, verify real impact in source first and branch cleanly:
     - **Architectural deadlock, Delete-First rewrite, or all-declined dispute (zero code fix)**: Stop immediately and present the concrete decision to the user (Delete-First rewrite / split / explicit exemption / reclassify stacked corner case to `P2`) — never ask a subagent to make product or architectural trade-off calls for the user.
     - **Confirmed localized residual defects (fixed & locally verified)**: Fix the merged confirmed R2 items per active role ownership, run all affected build/test/visual checks, then immediately hand off to **1 fresh zero-context read-only `research` subagent** for **Post-Cap Convergence Closeout** (Template 3b convergence framing — pass only the objective scope + merged confirmed R2 fix list, zero author rationalizations or steering toward `PASS`; ask it to verify each R2 fix and catch any new real `P0/P1`, regression, or structural damage, returning both `SIGN-OFF:` and `ARCHITECTURE:` verdicts):
       - If **Subagent Pass 1** returns BOTH `SIGN-OFF: PASS` and `ARCHITECTURE: PASS`, the final snapshot is cleanly signed off — proceed autonomously (e.g., to the next authorized batch, or to proposing `git commit`/`git push` — or executing an explicitly pre-authorized local commit) while transparently reporting the full chain (`Codex R1/R2 cap → R2 fixes verified → fresh read-only research subagent closeout PASS`) and still disclosing every previously declined R1/R2 blocker.
       - If **Subagent Pass 1** surfaces an architectural deadlock / Delete-First trigger, has **every** `BLOCK` item declined under §4.1 (zero code fix — never run an empty-list Pass 2 to manufacture `PASS`), or omits a valid verdict line, **hard-stop immediately** and escalate to the user.
       - If **Subagent Pass 1** uncovers new confirmed localized `P0/P1` or `ARCH-BLOCK` items, allow **at most 1 targeted fix pass** (following active-role ownership + running all affected build/test/visual checks) followed by **1 final convergence re-check in a brand-new fresh zero-context read-only `research` subagent** (Subagent Pass 2, scoped strictly to verifying Pass 1's confirmed fixes and catching regressions). Only when **Subagent Pass 2** returns BOTH `SIGN-OFF: PASS` and `ARCHITECTURE: PASS` may Antigravity close out cleanly (with the same full-chain disclosure `Codex R1/R2 cap → R2 fixes → Subagent Pass 1 fixes → Subagent Pass 2 closeout PASS` and disclosure of every declined R1/R2/Pass-1 blocker); any other outcome (`BLOCK` or missing/incomplete verdict lines) triggers an immediate **hard-stop** to escalate to the user (never run a 3rd subagent round).
       - If the host cannot spawn a read-only `research` subagent, stop and present the state to the user — never claim sign-off without an independent check.
   - **Codex quota/rate-limit fallback during formal sign-off**: If a formal Codex review exits with `failure_reason: quota` (usage limit / HTTP 429), **do not retry blindly**, and never silently skip sign-off or substitute author self-review. Report the quota hit clearly; with user consent (or after switching to `solo`), run the independent review via a fresh zero-context read-only `research` subagent per [roles.md §1a–1b](./roles.md#1b-codex-quota-exhaustion--rate-limit-fallback), and offer an optional one-off Codex re-audit (`--role standard` / `--role codex-lead`) once quota resets. Note on round continuity: `review_state.sh` only increments Codex's persisted round counter on successful (`exit 0`) Codex reviews, so if Codex R1 failed on quota and a `research` subagent handled R1 + fixes, invoke Codex later with `--review-round 1` (its first recorded Codex pass) while counting the completed subagent round(s) toward the host convergence budget.
