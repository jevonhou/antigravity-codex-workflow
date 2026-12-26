# Read-Only Planning Guide (Two-Track: Blind vs. Draft Review)

Use Codex as an independent read-only second architectural brain **before** writing code on non-trivial changes. Choose the track that matches the change's reversibility and blast radius — and in both tracks, **never impose artificial length limits or prescriptive checklists on how Codex thinks or audits**, so its independent judgment stays unfiltered.

## 1. Choose the Planning Track

| Track | When to Use | Workflow | Default `--effort` |
| :--- | :--- | :--- | :--- |
| **Track A: Strict Blind Planning** | Major / hard-to-reverse changes: system architecture, DB/storage/schema selection, major refactors, complex state machines, async concurrency/sync boundaries, auth/security boundaries, or sticky external integrations | Pass **only** the user's raw goal + repo pointers (zero Antigravity draft); both models plan independently in parallel, optional max 1 critique round on material divergence, then merge | `xhigh` (`max` for irreversible high-stakes foundations) |
| **Track B: Draft Plan Review** | Routine medium features: clear multi-file feature additions or single-module evolutions where full dual-blind is heavier than needed, yet unilateral planning still risks blind spots | Antigravity drafts the plan first, then hands the goal, repo pointers, and draft to a read-only Codex session for an open-ended natural review, verifies every point in code, and finalizes | `high` |
| **Skip Planning** | Trivial edits, localized UI/copy tweaks, small bugfixes, or obvious cheaply reversible changes | Proceed directly to implementation | None |

Decision order: (1) use **Track A** for major, risky, or hard-to-reverse changes; (2) **skip planning** for trivial or obviously reversible small changes; (3) default to **Track B** for remaining routine medium features.

> Under `swapped` or `codex-lead` in [roles.md](./roles.md), Codex's independent proposal in Track A carries extra weight as the lead technical/design proposal, still verified against real source code by Antigravity before execution. Under **`solo`**, run the same Track A / Track B discipline using a fresh zero-context read-only subagent (`research`) instead of invoking Codex (see [roles.md §1a](./roles.md#1a-solo-execution-matrix-zero-codex-calls)). For open-ended UI, visual, cover, or creative showdowns, apply the same anti-anchoring discipline via **Core Rule 8** in [SKILL.md](../SKILL.md#core-rules) (and [imagegen.md](./imagegen.md) for raster image showdowns).

---

## 2. Track A — Strict Blind Planning (Anti-Anchoring)

1. Pass **ONLY**:
   - The **user's verbatim goal / requirements** and fixed constraints, plus
   - Relevant **repository paths / existing code facts**.
2. **Do NOT include Antigravity's own draft plan, preferred option, steering hints, or artificial output constraints.** True blindness relies on giving Codex only the raw user requirement and codebase context so it surfaces genuine blind spots without anchoring. When the user explicitly rejects an existing architecture or superseded design document for a fresh rethink, explicitly declare those discarded patterns/docs out of bounds in `CONTEXT POINTERS` — and if the superseded rule lives inside repository `AGENTS.md` (which Codex CLI auto-loads), explicitly state the user override for that section (or remove the stale rule only with explicit user approval, keeping planning itself strictly read-only) so Codex is not anchored by legacy assumptions (when evolving within an approved system, keep existing contracts intact).
3. Run strictly read-only (`--mode exec --stage plan --sandbox read-only`) in the background while Antigravity drafts its own independent plan in parallel.

### Command & Prompt Template (Track A)

Use your Workhorse model (pass `--stage plan` so Monitor `plan` presets apply; omit `--model`/`--effort` for fields already covered by presets, otherwise omit `--model` to inherit `$CODEX_WORKER_MODEL` or `~/.codex/config.toml` or pass `--model gpt-6.3-astra` if enabled on your account) with **`--effort xhigh` by default** (escalate to **`--effort max`** for irreversible core schemas/migrations, auth/security boundaries, distributed sync, or system-wide rewrites):

```bash
<skill_dir>/scripts/run_codex.sh \
  --mode exec \
  --stage plan \
  --sandbox read-only \
  --effort xhigh \
  --cwd /path/to/repo \
  --label "<short human-readable label in user's language>" \
  --prompt "..."
```

Prompt template (write in the user's conversation language; keep it open-ended so Codex reasons freely):

```text
Act as a Principal Architect & Distinguished Systems Engineer at a world-class software engineering organization. Perform a strict READ-ONLY architectural planning pass (do NOT modify any files).

USER REQUIREMENT (VERBATIM):
<paste user goal and fixed constraints only>

CONTEXT POINTERS:
<relevant repo paths / existing entry points / runtime constraints>

Hold yourself to the standard of an architecture you would proudly sign and own in production for years — favor clean boundaries, realism, and long-term simplicity over safe boilerplate. Propose your independent plan grounded in the actual codebase, explicitly separating verified code facts from assumptions. Write in the user's conversation language in plain natural prose, keeping code identifiers, file paths, and commands verbatim.
```

### Optional 1-Round Cross-Critique (Only on Material Divergence)

Skip this step if both blind plans largely agree. Trigger it **only** when the two plans show a material structural disagreement (irreversible high-stakes decisions are already covered by Track A's `max` effort tier):

1. Reuse Codex's existing planning session with read-only locked (`--mode resume --stage plan --session <session_id> --cwd "<cwd_from_round_1>" --sandbox read-only --effort xhigh`, omitting `--effort` when covered by `plan` presets) and pass Antigravity's independent plan, asking Codex naturally to critique it against the codebase.
2. In parallel, Antigravity critiques Codex's plan against real codebase facts, product/UX fit, and over-engineering risk.
3. **Hard cap: max 1 critique round.** Never spiral into multi-round debates; synthesize immediately and let the user decide any remaining trade-off.

### Merge & User Handoff (Track A)

After both blind plans (and optional 1-round critique) complete:

1. **Verify Codex's assumptions and disputed claims against real source code** (never merge blindly).
2. Present ONE concise, human-readable proposal to the user with five clear sections:
   - **Shared consensus** (where both independent plans converge)
   - **Adopted from Codex** (concrete engineering or edge-case catches)
   - **Rejected / adjusted** (and why, e.g., over-engineering or UX mismatch)
   - **Module Responsibility & Boundary Contract** *(mandatory for multi-module, cross-layer, or new-subsystem work)*: lock a concise table defining for each module/layer: **(a) Owned read/write & canonical state responsibility**, **(b) One-way dependency direction**, **(c) Forbidden secondary derivations** (e.g., UI/projection layers must not recompute domain eligibility, budgets, or write side effects), and **(d) Size ceiling / explicit exemptions & concrete verification check** (default ceilings from `craft-architecture`; do not invent speculative file-count caps).
   - **Open trade-offs for the user** (stated neutrally with concrete consequences)

---

## 3. Track B — Draft Plan Review (Routine Medium Features)

Use Track B when a feature is non-trivial enough to benefit from a second pair of eyes, yet does not warrant full parallel dual-blind architecture design:

1. **Antigravity drafts the initial plan** grounded in the codebase.
2. **Hand the draft to read-only Codex naturally** (`--mode exec --stage plan --sandbox read-only --effort high`, omitting `--model`/`--effort` when covered by Monitor `plan` presets):

```bash
<skill_dir>/scripts/run_codex.sh \
  --mode exec \
  --stage plan \
  --sandbox read-only \
  --effort high \
  --cwd /path/to/repo \
  --label "<short human-readable label in user's language>" \
  --prompt "..."
```

Prompt template (write in the user's conversation language; **do not dictate how Codex should look for flaws** — ask naturally just as a human would):

```text
Act as a Principal Architect & Distinguished Engineer at a world-class software engineering organization. Perform a strict READ-ONLY review of the proposed plan below against the actual codebase (do NOT modify any files).

USER REQUIREMENT:
<user goal and constraints>

CONTEXT POINTERS:
<relevant repo paths / entry points>

PROPOSED PLAN (BY ANTIGRAVITY):
<paste Antigravity's draft plan>

Hold yourself to the bar of a system you would proudly own in production — favor clean boundaries and simplicity proportional to the actual problem: review this plan honestly against the real code without flattering weak trade-offs, and clearly distinguish real failure-mode or boundary flaws from optional defensive hardening. Write in the user's conversation language in plain natural prose, keeping code identifiers, file paths, and commands verbatim.
```

3. **Verify & Finalize (Antigravity)**: Check every point Codex raises against actual source code, adopt only fixes whose real-world impact justifies their complexity (explicitly reject plausible-sounding defensive bloat that is disproportionate to the task), include the **Module Responsibility & Boundary Contract** whenever the change touches cross-layer state or introduces a new subsystem, and surface any meaningful trade-offs to the user before coding.
