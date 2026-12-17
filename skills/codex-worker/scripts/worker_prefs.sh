#!/usr/bin/env bash
# Sourced by run_codex.sh. Read optional JSON settings without requiring a JSON runtime.

# Decode a single-line JSON string. Reject control characters before command
# substitution can silently strip trailing newlines from an invalid value.
read_json_string() {
  if command -v node >/dev/null 2>&1; then
    node -e '
      const value = JSON.parse(require("fs").readFileSync(0, "utf8"))?.[process.argv[1]];
      if (typeof value === "string" && !/[\x00-\x1f\x7f]/.test(value)) process.stdout.write(value);
    ' "$1"
  elif command -v python3 >/dev/null 2>&1; then
    python3 -c '
import json, sys
value = json.load(sys.stdin).get(sys.argv[1])
if isinstance(value, str) and all(ord(c) >= 32 and ord(c) != 127 for c in value):
    sys.stdout.write(value)
' "$1"
  elif command -v jq >/dev/null 2>&1; then
    jq -rs --arg key "$1" 'select(length == 1) | .[0][$key] | strings | select(all(explode[]; . >= 32 and . != 127))'
  else
    return 1
  fi
}

get_design_director() {
  local file="${STATE_DIR%/*}/ui-prefs.json" value="" source=default
  if [[ -n "$STATE_DIR" && -f "$file" && -r "$file" ]]; then
    value="$(read_json_string designDirector 2>/dev/null < "$file")" || value=""
  fi
  case "$value" in
    auto|codex|antigravity|subagent) source=prefs ;;
    *) value=auto ;;
  esac
  printf 'designDirector: %s\nsource: %s\n' "$value" "$source"
}

resolve_presets_file_path() {
  if [[ "${CODEX_WORKER_PRESETS_FILE+x}" == "x" ]]; then
    if is_disabled_flag "$CODEX_WORKER_PRESETS_FILE"; then
      return 1
    fi
    printf '%s\n' "$CODEX_WORKER_PRESETS_FILE"
    return 0
  fi
  [[ -n "$STATE_DIR" ]] || return 1
  printf '%s/presets.json\n' "${STATE_DIR%/*}"
}

apply_stage_presets() {
  EFFECTIVE_STAGE="$STAGE"
  if [[ -z "$EFFECTIVE_STAGE" ]]; then
    case "$MODE" in
      review) EFFECTIVE_STAGE="review" ;;
      resume) EFFECTIVE_STAGE="trim" ;;
    esac
  fi

  local preset_model=""
  local preset_effort=""
  local presets_file=""
  if [[ -n "$EFFECTIVE_STAGE" ]]; then
    presets_file="$(resolve_presets_file_path 2>/dev/null || true)"
  fi

  if [[ -n "$presets_file" && -f "$presets_file" && ( "$MODEL_CLI_SET" -eq 0 || "$EFFORT_CLI_SET" -eq 0 ) ]]; then
    local lookup_cwd="$LOOKUP_CWD"
    local git_main_root
    git_main_root="$(resolve_git_main_root "$lookup_cwd")"
    local lookup_out=""
    if command -v node >/dev/null 2>&1; then
      lookup_out="$(node -e '
        const fs = require("fs");
        const path = require("path");
        const [presetsPath, cwd, gitRoot, stage] = process.argv.slice(1);
        try {
          const data = JSON.parse(fs.readFileSync(presetsPath, "utf8"));
          if (!data || typeof data !== "object") process.exit(0);
          const norm = (p) => {
            if (!p || typeof p !== "string") return "";
            const resolved = path.resolve(p);
            return resolved.length > 1 ? resolved.replace(/\/+$/, "") : resolved;
          };
          const projects = data.projects && typeof data.projects === "object" ? data.projects : {};
          const keys = Object.keys(projects);
          const findMatch = (target) => {
            const t = norm(target);
            if (!t) return null;
            let bestKey = "";
            let bestLen = -1;
            for (const rawKey of keys) {
              const k = norm(rawKey);
              if (!k) continue;
              if (t === k || (k === "/" ? t.startsWith("/") : t.startsWith(k + "/"))) {
                if (k.length > bestLen) {
                  bestLen = k.length;
                  bestKey = rawKey;
                }
              }
            }
            return bestKey ? { key: bestKey, entry: projects[bestKey] } : null;
          };
          const projMatch = findMatch(cwd) || (gitRoot && gitRoot !== cwd ? findMatch(gitRoot) : null);
          const projStage = projMatch?.entry?.stages?.[stage] || {};
          const globalStage = data.global?.[stage] || {};
          const projModel = String(projStage.model || "").trim();
          const projEffort = String(projStage.effort || "").trim();
          const globModel = String(globalStage.model || "").trim();
          const globEffort = String(globalStage.effort || "").trim();
          const model = projModel || globModel;
          const modelSrc = projModel ? `project:${projMatch.key}:${stage}` : (globModel ? `global:${stage}` : "");
          const effort = projEffort || globEffort;
          const effortSrc = projEffort ? `project:${projMatch.key}:${stage}` : (globEffort ? `global:${stage}` : "");
          process.stdout.write(`${model}\n${modelSrc}\n${effort}\n${effortSrc}\n`);
        } catch {}
      ' "$presets_file" "$lookup_cwd" "$git_main_root" "$EFFECTIVE_STAGE" 2>/dev/null || true)"
    elif command -v python3 >/dev/null 2>&1; then
      lookup_out="$(python3 -c '
import json, os, sys
presets_path, cwd, git_root, stage = sys.argv[1:5]
def norm(p):
    if not p or not isinstance(p, str): return ""
    r = os.path.abspath(p)
    return r.rstrip("/") if len(r) > 1 else r
try:
    with open(presets_path, "r", encoding="utf-8") as f:
        data = json.load(f)
    if not isinstance(data, dict): sys.exit(0)
    projects = data.get("projects") if isinstance(data.get("projects"), dict) else {}
    def find_match(target):
        t = norm(target)
        if not t: return None
        best_k, best_len = "", -1
        for rk in projects.keys():
            k = norm(rk)
            if not k: continue
            if t == k or (t.startswith("/") if k == "/" else t.startswith(k + "/")):
                if len(k) > best_len:
                    best_len, best_k = len(k), rk
        return (best_k, projects[best_k]) if best_k else None
    pm = find_match(cwd) or (find_match(git_root) if git_root and git_root != cwd else None)
    ps = ((pm[1].get("stages") or {}).get(stage) or {}) if pm and isinstance(pm[1], dict) else {}
    gs = ((data.get("global") or {}).get(stage) or {}) if isinstance(data.get("global"), dict) else {}
    pm_m = str(ps.get("model") or "").strip()
    pm_e = str(ps.get("effort") or "").strip()
    gm_m = str(gs.get("model") or "").strip()
    gm_e = str(gs.get("effort") or "").strip()
    m = pm_m or gm_m
    m_src = f"project:{pm[0]}:{stage}" if pm_m else (f"global:{stage}" if gm_m else "")
    e = pm_e or gm_e
    e_src = f"project:{pm[0]}:{stage}" if pm_e else (f"global:{stage}" if gm_e else "")
    sys.stdout.write(f"{m}\n{m_src}\n{e}\n{e_src}\n")
except Exception:
    pass
' "$presets_file" "$lookup_cwd" "$git_main_root" "$EFFECTIVE_STAGE" 2>/dev/null || true)"
    fi
    if [[ -n "$lookup_out" ]]; then
      local preset_model_src=""
      local preset_effort_src=""
      {
        IFS= read -r preset_model || true
        IFS= read -r preset_model_src || true
        IFS= read -r preset_effort || true
        IFS= read -r preset_effort_src || true
      } <<< "$lookup_out"
      local used_model_src=""
      local used_effort_src=""
      if [[ "$MODEL_CLI_SET" -eq 0 && -n "$preset_model" ]]; then
        MODEL="$preset_model"
        used_model_src="$preset_model_src"
      fi
      if [[ "$EFFORT_CLI_SET" -eq 0 && -n "$preset_effort" ]]; then
        EFFORT="$preset_effort"
        used_effort_src="$preset_effort_src"
      fi
      if [[ -n "$used_model_src" && -n "$used_effort_src" ]]; then
        if [[ "$used_model_src" == "$used_effort_src" ]]; then
          PRESET_SOURCE="$used_model_src (model=$MODEL, effort=$EFFORT)"
        else
          PRESET_SOURCE="model=$MODEL [$used_model_src], effort=$EFFORT [$used_effort_src]"
        fi
      elif [[ -n "$used_model_src" ]]; then
        PRESET_SOURCE="$used_model_src (model=$MODEL)"
      elif [[ -n "$used_effort_src" ]]; then
        PRESET_SOURCE="$used_effort_src (effort=$EFFORT)"
      fi
    fi
  fi

  if [[ "$MODEL_CLI_SET" -eq 0 && -z "$MODEL" && -n "${CODEX_WORKER_MODEL:-}" ]]; then
    MODEL="$CODEX_WORKER_MODEL"
  fi
  if [[ "$EFFORT_CLI_SET" -eq 0 && -z "$EFFORT" && -n "${CODEX_WORKER_EFFORT:-}" ]]; then
    EFFORT="$CODEX_WORKER_EFFORT"
  fi
}
