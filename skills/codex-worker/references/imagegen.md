# Raster Image Generation & Visual Collaboration (`imagegen`)

Follow **Core Rule 8 (Cross-Medium Anti-Anchoring)** in [SKILL.md](../SKILL.md#core-rules) to choose the image collaboration mode before dispatching Codex `imagegen` — never mix approved production with blind creative exploration.

Under **`solo`** (zero Codex calls), or when the user explicitly requests Antigravity's native generator or `codex`/`imagegen` is unavailable, use the host's native `image-generator` directly (for open-ended exploration under `solo`, generate distinct concepts on the host or ask the user whether to allow a one-off `--role standard` Codex showdown).

## 1. Mode Selection

| Mode | When to Use | Inputs to Codex | Default `--effort` |
| :--- | :--- | :--- | :--- |
| **Mode A: Shared-Brief Production** | Visual direction is **approved** and you need style-consistent raster assets (hero backgrounds, thumbnails, textures, avatars, product shots) | Locked shared visual brief (style, composition, aspect ratio, palette, text negative space) led by the UI/visual owner in [roles.md](./roles.md) | `medium` |
| **Mode B: Blind Creative Showdown** | Visual direction is **open/undecided**, old covers/templates were **rejected**, or the user asks both models to compete (*"一起出图看看谁好" / "推翻重来" / "让小柯自己判断"*) | Objective raw inputs only (verbatim user feedback, real product screenshots/facts, hard platform aspect/crop/safe-area bounds) — zero Antigravity scene, composition, palette, medium, or image prompt | `high` |

> **Skip `imagegen`** for UI icons, simple geometric graphics, CSS gradients, technical diagrams, or charts that SVG or code renders crisply.

---

## 2. Mode B — Blind Creative Showdown (Image-Specific Protocol)

1. **Two-way blinding & zero creative prescription**: Do not pre-select photography vs. graphic poster vs. illustration vs. collage vs. 3D, dark/light theme, props, typography, or text/no-text. Instruct Codex to state its brief aesthetic diagnosis and independent creative direction **first**, then invoke `imagegen`. In parallel (or **before** viewing Codex's output), Antigravity must lock and generate its own independent version so neither side anchors on the other.
2. **Project-preserving isolation against discarded templates (`--isolated-dir`)**: When the user rejects an existing cover or visual template, stage ONLY the needed objective inputs (e.g. real app screenshots) in a fresh `"${TMPDIR:-/tmp}"` directory and invoke `run_codex.sh` with **`--cwd /path/to/project --isolated-dir "$ISO_DIR"`**. Keeping `--cwd` on the real project preserves project-scoped `roles.v1.tsv` (including `solo` blocking), `presets.json`, and Codex Monitor project grouping, while `--isolated-dir` launches Codex inside `$ISO_DIR` to prevent automatic loading of project `AGENTS.md`/`DESIGN.md` and default workspace discovery of discarded covers.
3. **Sandbox & honest isolation boundary**: `imagegen` inherits `$CODEX_WORKER_SANDBOX` or defaults to `workspace-write` (pass `--sandbox danger-full-access` if the OS sandbox blocks `imagegen` or asset export). `--isolated-dir` changes the working directory to avoid automatic `AGENTS.md` loading and local workspace discovery — it is **not** an OS kernel ban on reading arbitrary paths under `danger-full-access` — so always keep the explicit prompt prohibition against reading historical covers or superseded visual rules.
4. **Fresh session on multi-round rethinks (and safe resume rule)**: If the user rejects an entire showdown round and asks for a brand-new round, launch a **fresh `--mode exec` session** — never `--mode resume` the rejected session, which carries discarded compositions in context. If an interrupted `--isolated-dir` run ever needs `--mode resume --session <id>`, **omit `--cwd`** (never pass the temporary `/tmp/...` `cwd:` back as `--cwd`) so `run_codex.sh` restores `projectPath` and preserves project-scoped `solo` guards (note: implicit `resume` without `--cwd` falls back to global presets per wrapper contract).
5. **Honest side-by-side labeling**: Explicitly disclose to the user whether they are comparing an **Independent Blind Creative Showdown** or a **Same-Composition Dual-Engine Texture Comparison**.

```bash
# Stage ONLY objective inputs in an isolated directory when old covers/templates were rejected
ISO_DIR="$(mktemp -d "${TMPDIR:-/tmp}/codex-visual-showdown.XXXXXX")"
cp /path/to/real-product-screenshot.png "$ISO_DIR/product.png"

# Keep --cwd on the real project so project roles (including solo), presets, and Monitor grouping stay intact;
# omit --model/--effort for fields covered by Monitor `imagegen` presets;
# pass --sandbox danger-full-access if OS sandbox blocks imagegen or cross-dir copy
<skill_dir>/scripts/run_codex.sh \
  --stage imagegen \
  --cwd /path/to/project \
  --isolated-dir "$ISO_DIR" \
  --effort high \
  --label "<short human-readable label in user's language>" \
  --prompt "Act as a World-Class Creative Director & Brand Visual Director at a premier international design studio. Perform an independent blind creative showdown. Write in the user's conversation language in plain natural prose. Do NOT read or reference any historical covers or superseded visual guidelines.

USER GOAL & FEEDBACK (VERBATIM):
<paste user goal and feedback verbatim>

OBJECTIVE PRODUCT FACTS & ASSETS:
<what the product does; this isolated workspace contains ONLY real product screenshot ./product.png>

HARD PLATFORM DISPLAY & CROP CONSTRAINTS:
<aspect ratio, dimensions, system badge/button safe areas>

REQUIREMENTS:
1. Choose the visual medium and creative direction completely independently (photography, graphic poster, illustration, collage, 3D, layout, light/dark palette, typography/no-text are all yours to decide).
2. Reject generic stock clichés and safe mediocrity — hold yourself to the portfolio bar of a top international creative studio (ask yourself before rendering: if this artwork represented the brand long-term, would I proudly sign my name to it?).
3. Output a concise aesthetic diagnosis and your chosen creative direction FIRST.
4. Then invoke your image generation tool, save the result to ./showdown-codex.png, and print its absolute path and pixel dimensions."
```

---

## 3. Mode A — Shared-Brief Production (Batched Assets)

1. **Batch all needed images into ONE `codex exec` call** whenever possible to minimize token/quota overhead.
2. Specify explicit aspect ratio (`16:9`, `1:1`, `3:4`, `9:16`), art style/lighting, negative space for UI overlays, and `"no text, no watermark"` unless text is intentional.
3. Have Codex save/copy outputs directly into the target asset directory (e.g. `./public/images/<name>.png`).

```bash
# Omit --model/--effort for fields covered by Monitor `imagegen` presets;
# inherits $CODEX_WORKER_SANDBOX or defaults to workspace-write (pass --sandbox danger-full-access if OS sandbox blocks imagegen or cross-dir copy)
<skill_dir>/scripts/run_codex.sh \
  --stage imagegen \
  --cwd /path/to/project \
  --effort medium \
  --label "<short human-readable label in user's language>" \
  --prompt "Use your image generation tool to create the following images. Copy each generated PNG into ./public/images/<name>.png and print its absolute path and dimensions:
1. hero-bg — <subject, style, lighting, composition, 16:9, negative space on left for headline, no text, no watermark>
2. <name> — <detailed prompt>"
```

*(Codex typically writes originals under `~/.codex/generated_images/<session>/` before copying them to your requested destination.)*

---

## 4. Mandatory Local Verification (Both Modes)

1. Verify actual format and dimensions with `file <path>`.
2. Visually inspect every generated image directly with `read_file` (legibility, safe-area clearance, artifact check) before presenting or wiring into code.
3. Copy approved assets to their final project path, then remove any temporary `$ISO_DIR`.
