# Blind Independent Planning Guide (Read-Only)

Use Codex as an independent second architectural brain **before** writing code on major changes. Running both Antigravity and Codex independently eliminates confirmation bias and exposes structural, UX, and failure-mode flaws before implementation starts (under `swapped` or `codex-lead` in [roles.md](./roles.md), Codex's independent proposal serves as the lead technical/design proposal, still verified against real code by Antigravity before execution).

## 1. When to Trigger (and When to Skip)

- **Trigger**: System architecture design, database/storage/schema selection, major refactors, complex state machines, async concurrency/sync boundaries, or hard-to-reverse external integrations.
- **Skip**: Routine features, localized UI/copy changes, small bugfixes, or any change whose design is already obvious and cheaply reversible.

## 2. Strict Blindness Rule (Anti-Anchoring)

1. Pass ONLY:
   - The **user's verbatim goal / requirements** and fixed constraints, plus
   - Relevant **repository paths / existing code facts**.
2. **Do NOT include Antigravity's own draft plan, preferred option, or leading bias.** Models naturally anchor on an existing draft instead of surfacing genuine blind spots.
3. Run strictly read-only (`--mode exec --sandbox read-only`) in the background while Antigravity drafts its own independent plan in parallel.

## 3. Command & Prompt Template

Use your Workhorse model (pass `--stage plan` so Monitor `plan` presets apply; omit `--model`/`--effort` for fields already covered by presets, otherwise omit `--model` to inherit `$CODEX_WORKER_MODEL` or `~/.codex/config.toml` or pass `--model gpt-6.3-astra` if enabled on your account) with **`--effort xhigh` by default** — because blind planning only triggers on high-leverage designs and runs in parallel with Antigravity. Escalate to **`--effort max`** (where supported by your model) for irreversible high-stakes foundations such as core DB schemas/live data migrations, auth/security boundaries, distributed sync protocols, or system-wide rewrites:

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

Prompt template (write in the user's conversation language):

```text
Perform a strict READ-ONLY architectural planning pass (do NOT modify any files).

USER REQUIREMENT (VERBATIM):
<paste user goal and fixed constraints only>

CONTEXT POINTERS:
<relevant repo paths / existing entry points / runtime constraints>

OUTPUT REQUIREMENTS (concise, high-signal; write in the user's conversation language in plain natural prose, keeping code identifiers, file paths, and commands verbatim):
1. Recommended architecture, data flow, and contract boundaries
2. Top 3-5 concrete failure modes, edge cases, or concurrency/migration risks grounded in the actual codebase
3. Key trade-offs and rejected alternatives (with reasons)
4. Explicitly separate [Verified in code] facts from [Assumption] items — never present guesses as facts
```

## 4. Optional 1-Round Cross-Critique (Only on Material Divergence)

Skip this step if both blind plans largely agree. Trigger it **only** when the two plans show a material structural disagreement or the decision is hard to reverse (core schema, sync protocol, major infra lock-in):

1. Reuse Codex's existing planning session with read-only locked (`--mode resume --stage plan --session <session_id> --cwd "<cwd_from_round_1>" --sandbox read-only --effort xhigh`, omitting `--effort` when covered by `plan` presets) and pass Antigravity's independent plan, asking Codex strictly to **attack its flaws, hidden failure modes, and missed edge cases** (no polite agreement).
2. In parallel, Antigravity critiques Codex's plan against real codebase facts, product/UX fit, and over-engineering risk.
3. **Hard cap: max 1 critique round.** Never spiral into multi-round debates; synthesize immediately and let the user decide any remaining trade-off.

## 5. Merge & User Handoff (Antigravity)

After both blind plans (and optional 1-round critique) complete:

1. **Verify Codex's `[Assumption]` items and disputed claims against real source code** (never merge blindly).
2. Present ONE concise, human-readable proposal to the user with four clear sections:
   - **Shared consensus** (where both independent plans converge)
   - **Adopted from Codex** (concrete engineering or edge-case catches)
   - **Rejected / adjusted** (and why, e.g., over-engineering or UX mismatch)
   - **Open trade-offs for the user** (stated neutrally with concrete consequences)
