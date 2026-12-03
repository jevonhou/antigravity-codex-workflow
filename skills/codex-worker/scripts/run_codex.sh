#!/usr/bin/env bash
set -euo pipefail

if [[ "${CODEX_WORKER_ACTIVE:-0}" == "1" ]]; then
  echo "error: nested run_codex.sh invocation is not allowed (CODEX_WORKER_ACTIVE=1)" >&2
  exit 2
fi

MODE="exec"
CWD=""
CWD_SET=0
MODEL=""
MODEL_CLI_SET=0
EFFORT=""
EFFORT_CLI_SET=0
STAGE=""
EFFECTIVE_STAGE=""
PRESET_SOURCE=""
SANDBOX="workspace-write"
SANDBOX_SET=0
WORKTREE=0
SKIP_GIT_CHECK=1
SESSION_ID=""
REVIEW_SELECTOR=()
OUT_FILE=""
OUT_USER_SET=0
LOG_FILE=""
PROMPT=""
PROMPT_SET=0
LABEL=""
TASK_NAME="${CODEX_WORKER_TASK:-}"
CONVERSATION_ID=""
CONVERSATION_TITLE=""
WRAPPER_START_TIME=""
ADD_DIRS=()
CLEANUP_FILES=()
CHILD_PID=""
CHILD_ISOLATED=0
LAUNCHING=0
PENDING_SIGNAL=""
LOG_READY=0
TERMINATING=0
STATE_ENABLED=0
STATE_DIR=""
STATE_FILE=""
RUN_ID=""
STARTED_AT=""
PROMPT_PREVIEW=""
REPORT_CWD=""
EXTRACTED_SESSION=""
EXTRACTED_TOKENS=""

cleanup() {
  if [[ ${#CLEANUP_FILES[@]} -gt 0 ]]; then
    rm -f -- "${CLEANUP_FILES[@]}"
  fi
}

iso_utc_now() {
  date -u '+%Y-%m-%dT%H:%M:%SZ' 2>/dev/null || printf ''
}

json_escape() {
  local raw="$1"
  raw="${raw//\\/\\\\}"
  raw="${raw//\"/\\\"}"
  raw="${raw//$'\t'/\\t}"
  raw="${raw//$'\r'/\\r}"
  raw="${raw//$'\n'/\\n}"
  raw="$(printf '%s' "$raw" | tr -d '\000-\037')"
  printf '%s' "$raw"
}

sanitize_single_line() {
  local raw="$1"
  local max_len="${2:-120}"
  raw="$(printf '%s' "$raw" | tr '\r\n\t' '   ' | tr -cd '[:print:]\200-\377' | sed -E 's/^[[:space:]]+//; s/[[:space:]]+$//; s/[[:space:]]+/ /g')"
  if [[ ${#raw} -gt $max_len ]]; then
    raw="${raw:0:$((max_len - 1))}…"
  fi
  printf '%s' "$raw"
}

fetch_antigravity_conversation_title() {
  local conv_id="$1"
  local ls_addr="${ANTIGRAVITY_LS_ADDRESS:-}"
  [[ -n "$conv_id" && -n "$ls_addr" && -n "${ANTIGRAVITY_CSRF_TOKEN:-}" ]] || return 0
  # Only allow loopback addresses so CSRF tokens can never be sent to remote hosts.
  local loopback_re='^(localhost|127\.0\.0\.1|\[::1\]):[0-9]{1,5}$'
  [[ "$ls_addr" =~ $loopback_re ]] || return 0
  command -v curl >/dev/null 2>&1 || return 0
  local resp=""
  # Disable ~/.curlrc (-q) and all proxies (--noproxy '*') and pass headers via stdin.
  resp="$(
    curl -q --noproxy '*' -sS --max-time 1 -X POST \
      -K - \
      -d "{\"conversationId\":\"$(json_escape "$conv_id")\"}" \
      "http://${ls_addr}/product.v1.ConversationService/GetConversation" <<EOF 2>/dev/null || true
header = "Content-Type: application/json"
header = "Connect-Protocol-Version: 1"
header = "x-antigravity-csrf-token: ${ANTIGRAVITY_CSRF_TOKEN}"
EOF
  )"
  [[ -n "$resp" ]] || return 0
  local parsed=""
  if command -v node >/dev/null 2>&1; then
    parsed="$(printf '%s' "$resp" | node -e '
      try {
        const d = JSON.parse(require("fs").readFileSync(0, "utf8"));
        const c = d.conversation || d || {};
        const title = (c.annotations && c.annotations.title) || (c.state && c.state.summary) || "";
        if (title) process.stdout.write(String(title));
      } catch {}
    ' 2>/dev/null || true)"
  elif command -v python3 >/dev/null 2>&1; then
    parsed="$(printf '%s' "$resp" | python3 -c '
import json, sys
try:
    d = json.load(sys.stdin)
    c = d.get("conversation", d) if isinstance(d, dict) else {}
    t = ((c.get("annotations") or {}).get("title") or (c.get("state") or {}).get("summary") or "")
    if t:
        sys.stdout.write(str(t))
except Exception:
    pass
' 2>/dev/null || true)"
  fi
  if [[ -n "$parsed" ]]; then
    sanitize_single_line "$parsed" 80
  fi
}

is_disabled_flag() {
  local lower=""
  lower="$(printf '%s' "$1" | tr '[:upper:]' '[:lower:]')"
  case "$lower" in
    ""|off|none|0) return 0 ;;
    *) return 1 ;;
  esac
}

resolve_state_root_dir() {
  local requested_dir=""
  if [[ "${CODEX_WORKER_STATE_DIR+x}" == "x" ]]; then
    requested_dir="$CODEX_WORKER_STATE_DIR"
  elif [[ -n "${XDG_STATE_HOME:-}" ]]; then
    requested_dir="${XDG_STATE_HOME%/}/codex-worker/runs"
  elif [[ -n "${HOME:-}" ]]; then
    requested_dir="${HOME%/}/.local/state/codex-worker/runs"
  fi
  if is_disabled_flag "$requested_dir"; then
    return 1
  fi
  printf '%s\n' "$requested_dir"
}

resolve_presets_file_path() {
  if [[ "${CODEX_WORKER_PRESETS_FILE+x}" == "x" ]]; then
    if is_disabled_flag "$CODEX_WORKER_PRESETS_FILE"; then
      return 1
    fi
    printf '%s\n' "$CODEX_WORKER_PRESETS_FILE"
    return 0
  fi
  local runs_dir=""
  runs_dir="$(resolve_state_root_dir 2>/dev/null || true)"
  [[ -n "$runs_dir" ]] || return 1
  printf '%s/presets.json\n' "$(dirname -- "$runs_dir")"
}

resolve_git_main_root() {
  local dir="$1"
  [[ -n "$dir" && -d "$dir" ]] || return 0
  command -v git >/dev/null 2>&1 || return 0
  local common_dir=""
  common_dir="$(git -C "$dir" rev-parse --path-format=absolute --git-common-dir 2>/dev/null || true)"
  if [[ -z "$common_dir" ]]; then
    common_dir="$(git -C "$dir" rev-parse --git-common-dir 2>/dev/null || true)"
    if [[ -n "$common_dir" && "$common_dir" != /* ]]; then
      common_dir="${dir%/}/${common_dir}"
    fi
  fi
  if [[ -n "$common_dir" && "$(basename -- "$common_dir")" == ".git" ]]; then
    resolve_existing_dir "$(dirname -- "$common_dir")" 2>/dev/null || true
  fi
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
    local lookup_cwd="$CWD"
    local git_main_root=""
    # When resuming without an explicit --cwd, do not guess project presets from caller directory.
    if [[ "$MODE" == "resume" && "$CWD_SET" -eq 0 ]]; then
      lookup_cwd=""
    else
      git_main_root="$(resolve_git_main_root "$CWD")"
    fi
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

init_state_tracking() {
  local requested_dir=""
  requested_dir="$(resolve_state_root_dir 2>/dev/null || true)"
  if [[ -z "$requested_dir" ]]; then
    STATE_ENABLED=0
    return 0
  fi

  if ! mkdir -p -- "$requested_dir" 2>/dev/null; then
    STATE_ENABLED=0
    return 0
  fi
  chmod -- 700 "$requested_dir" 2>/dev/null || true

  local resolved_state_dir=""
  resolved_state_dir="$(resolve_existing_dir "$requested_dir" 2>/dev/null || true)"
  if [[ -z "$resolved_state_dir" ]]; then
    STATE_ENABLED=0
    return 0
  fi

  STATE_DIR="$resolved_state_dir"
  STARTED_AT="$(iso_utc_now)"
  local stamp
  stamp="$(date -u '+%Y%m%dT%H%M%SZ' 2>/dev/null || printf 'run')"
  RUN_ID="${stamp}-$$-${RANDOM}"
  STATE_FILE="${STATE_DIR}/${RUN_ID}.json"
  STATE_ENABLED=1
  WRAPPER_START_TIME="$(ps -p "$$" -o lstart= 2>/dev/null | sed -E 's/^[[:space:]]+//; s/[[:space:]]+$//; s/[[:space:]]+/ /g' || true)"

  if [[ -n "$LABEL" ]]; then
    LABEL="$(sanitize_single_line "$LABEL" 120)"
  fi
  if [[ -n "$TASK_NAME" ]]; then
    TASK_NAME="$(sanitize_single_line "$TASK_NAME" 80)"
  fi
  CONVERSATION_ID="${ANTIGRAVITY_CONVERSATION_ID:-}"
  if [[ -n "$CONVERSATION_ID" ]]; then
    CONVERSATION_TITLE="$(fetch_antigravity_conversation_title "$CONVERSATION_ID")"
  fi
  if [[ "$HAS_PROMPT" -eq 1 && -s "$PROMPT_FILE" ]]; then
    local first_line=""
    first_line="$(awk 'NF { print; exit }' "$PROMPT_FILE" 2>/dev/null || true)"
    PROMPT_PREVIEW="$(sanitize_single_line "$first_line" 140)"
  elif [[ "$MODE" == "review" && ${#REVIEW_SELECTOR[@]} -gt 0 ]]; then
    PROMPT_PREVIEW="$(sanitize_single_line "review ${REVIEW_SELECTOR[*]}" 140)"
  fi
}

write_state_file() {
  [[ "$STATE_ENABLED" -eq 1 ]] || return 0
  local run_status="$1"
  local exit_code_val="$2"
  local finished_at_val="$3"
  local now_ts
  now_ts="$(iso_utc_now)"

  local state_cwd="${REPORT_CWD:-${CWD:-}}"
  local state_session="${EXTRACTED_SESSION:-$SESSION_ID}"
  local state_sandbox="$SANDBOX"
  if [[ "$MODE" == "review" ]]; then
    state_sandbox="read-only"
  elif [[ "$MODE" == "resume" && "$SANDBOX_SET" -eq 0 ]]; then
    state_sandbox=""
  fi
  local state_out_file=""
  if [[ "$run_status" == "ok" && -s "$OUT_FILE" ]]; then
    state_out_file="$OUT_FILE"
  elif [[ "$OUT_USER_SET" -eq 0 && -s "$OUT_FILE" ]]; then
    state_out_file="$OUT_FILE"
  fi
  local exit_json="null"
  if [[ -n "$exit_code_val" ]]; then
    exit_json="$exit_code_val"
  fi
  local tokens_json="null"
  local tokens_digits="${EXTRACTED_TOKENS//,/}"
  if [[ -n "$tokens_digits" && "$tokens_digits" =~ ^[0-9]+$ ]]; then
    tokens_digits="${tokens_digits#"${tokens_digits%%[!0]*}"}"
    tokens_json="${tokens_digits:-0}"
  fi
  local child_pid_json="null"
  if [[ -n "$CHILD_PID" && "$CHILD_PID" =~ ^[0-9]+$ ]]; then
    child_pid_json="$CHILD_PID"
  fi
  local finished_json="null"
  if [[ -n "$finished_at_val" ]]; then
    finished_json="\"$(json_escape "$finished_at_val")\""
  fi

  local tmp_state=""
  tmp_state="$(mktemp "${STATE_DIR}/.tmp.${RUN_ID}.XXXXXX" 2>/dev/null || true)"
  [[ -n "$tmp_state" ]] || return 0

  if (
    umask 077
    printf '{\n'
    printf '  "version": 1,\n'
    printf '  "runId": "%s",\n' "$(json_escape "$RUN_ID")"
    printf '  "label": "%s",\n' "$(json_escape "$LABEL")"
    printf '  "task": "%s",\n' "$(json_escape "$TASK_NAME")"
    printf '  "conversationId": "%s",\n' "$(json_escape "$CONVERSATION_ID")"
    printf '  "conversationTitle": "%s",\n' "$(json_escape "$CONVERSATION_TITLE")"
    printf '  "mode": "%s",\n' "$(json_escape "$MODE")"
    printf '  "stage": "%s",\n' "$(json_escape "$EFFECTIVE_STAGE")"
    printf '  "presetSource": "%s",\n' "$(json_escape "$PRESET_SOURCE")"
    printf '  "model": "%s",\n' "$(json_escape "$MODEL")"
    printf '  "effort": "%s",\n' "$(json_escape "$EFFORT")"
    printf '  "sandbox": "%s",\n' "$(json_escape "$state_sandbox")"
    printf '  "cwd": "%s",\n' "$(json_escape "$state_cwd")"
    printf '  "promptPreview": "%s",\n' "$(json_escape "$PROMPT_PREVIEW")"
    printf '  "wrapperPid": %s,\n' "$$"
    printf '  "wrapperStartTime": "%s",\n' "$(json_escape "$WRAPPER_START_TIME")"
    printf '  "childPid": %s,\n' "$child_pid_json"
    printf '  "logFile": "%s",\n' "$(json_escape "$LOG_FILE")"
    printf '  "outFile": "%s",\n' "$(json_escape "$state_out_file")"
    printf '  "sessionId": "%s",\n' "$(json_escape "$state_session")"
    printf '  "tokensUsed": %s,\n' "$tokens_json"
    printf '  "status": "%s",\n' "$(json_escape "$run_status")"
    printf '  "exitCode": %s,\n' "$exit_json"
    printf '  "startedAt": "%s",\n' "$(json_escape "$STARTED_AT")"
    printf '  "updatedAt": "%s",\n' "$(json_escape "$now_ts")"
    printf '  "finishedAt": %s\n' "$finished_json"
    printf '}\n'
  ) >"$tmp_state" 2>/dev/null; then
    chmod -- 600 "$tmp_state" 2>/dev/null || true
    mv -f -- "$tmp_state" "$STATE_FILE" 2>/dev/null || rm -f -- "$tmp_state" 2>/dev/null || true
  else
    rm -f -- "$tmp_state" 2>/dev/null || true
  fi
}

extract_log_metadata() {
  EXTRACTED_SESSION=""
  EXTRACTED_TOKENS=""
  local extracted_workdir=""
  REPORT_CWD="${CWD:-$(pwd -P)}"

  if [[ "$LOG_READY" -eq 1 && -f "$LOG_FILE" ]]; then
    EXTRACTED_SESSION="$(grep -m1 '^session id:' "$LOG_FILE" | sed 's/^session id:[[:space:]]*//' || true)"
    extracted_workdir="$(grep -m1 '^workdir:' "$LOG_FILE" | sed 's/^workdir:[[:space:]]*//' || true)"
    EXTRACTED_TOKENS="$(awk '
      prev == "tokens used" && $0 ~ /^[[:space:]]*[0-9][0-9,]*[[:space:]]*$/ {
        gsub(/[[:space:]]/, "", $0)
        last = $0
      }
      { prev = $0 }
      END { if (last != "") print last }
    ' "$LOG_FILE" || true)"
  fi

  if [[ -n "$extracted_workdir" ]]; then
    REPORT_CWD="$extracted_workdir"
  elif [[ "$MODE" == "resume" && "$CWD_SET" -eq 0 ]]; then
    REPORT_CWD="(session default)"
  fi
}

emit_report() {
  local status_label="$1"
  local exit_code="$2"
  local git_dirty=""

  extract_log_metadata
  local extracted_session="$EXTRACTED_SESSION"
  local tokens_used="$EXTRACTED_TOKENS"
  local report_cwd="$REPORT_CWD"

  echo "status: $status_label (exit $exit_code)"
  echo "mode: $MODE"
  [[ -n "$PRESET_SOURCE" ]] && echo "preset: $PRESET_SOURCE"
  echo "cwd: $report_cwd"
  [[ -n "$extracted_session" ]] && echo "session_id: $extracted_session"
  [[ -n "$tokens_used" ]] && echo "tokens_used: $tokens_used"
  [[ -n "$LOG_FILE" ]] && echo "log_file: $LOG_FILE"
  [[ -n "$OUT_FILE" ]] && echo "out_file: $OUT_FILE"

  if [[ "$exit_code" -ne 0 && -d "$report_cwd" ]] && command -v git >/dev/null 2>&1; then
    git_dirty="$(git -C "$report_cwd" status --short 2>/dev/null | head -n 20 || true)"
    if [[ -n "$git_dirty" ]]; then
      echo "--- WORKTREE CHANGES ---"
      printf '%s\n' "$git_dirty"
    fi
  fi

  echo "--- FINAL REPORT ---"
  if [[ -n "${RUN_OUT_FILE:-}" && -s "$RUN_OUT_FILE" ]]; then
    cat -- "$RUN_OUT_FILE"
  elif [[ "$LOG_READY" -eq 1 && -f "$LOG_FILE" ]]; then
    echo "(no -o final message written; tail of raw log:)"
    tail -n 40 -- "$LOG_FILE"
  else
    echo "(interrupted before Codex started)"
  fi

  if [[ "$exit_code" -ne 0 && "$LOG_READY" -eq 1 && -f "$LOG_FILE" ]]; then
    echo "--- ERROR LOG TAIL ---"
    tail -n 40 -- "$LOG_FILE"
  fi
}

live_child_pids() {
  local tracked="$1"
  local processes pid
  if [[ "$CHILD_ISOLATED" -eq 1 && -z "$tracked" ]] && ! kill -0 "$CHILD_PID" 2>/dev/null &&
     ! kill -0 -- "-$CHILD_PID" 2>/dev/null; then
    return
  fi
  if ! processes="$(ps -A -o pid= -o ppid= -o pgid= -o stat= 2>/dev/null)"; then
    # Some sandboxes block ps. Keep polling the group or the known positive PIDs.
    if [[ "$CHILD_ISOLATED" -eq 1 ]]; then
      printf '%s\n' "$CHILD_PID"
    else
      for pid in ${tracked:-$CHILD_PID}; do
        if kill -0 "$pid" 2>/dev/null; then printf '%s\n' "$pid"; fi
      done
    fi
    return
  fi
  # Zombies can remain in the process table until their parent reaps them. They cannot write.
  awk \
    -v leader="$CHILD_PID" -v isolated="$CHILD_ISOLATED" -v tracked="${tracked//$'\n'/ }" '
    BEGIN {
      tree[leader] = 1
      count = split(tracked, previous)
      for (i = 1; i <= count; i++) tree[previous[i]] = 1
    }
    {
      parent[$1] = $2
      pgid[$1] = $3
      if ($4 !~ /^Z/) live[$1] = 1
      if (isolated && $3 == leader) tree[$1] = 1
    }
    END {
      # Follow PPIDs (catches descendants that called setsid() into a new session)
      # and keep previously seen descendants even if they were reparented.
      do {
        added = 0
        for (pid in parent) {
          if (!(pid in tree) && parent[pid] in tree) {
            tree[pid] = 1
            added = 1
          }
        }
      } while (added)
      for (pid in tree) if (pid in live) print pid
    }' <<< "$processes"
}

signal_child_tree() {
  local signal="$1"
  local pids="$2"
  local pid
  if [[ "$CHILD_ISOLATED" -eq 1 ]]; then
    # A signal can arrive before setsid() creates the group. Signal the direct child then.
    if ! kill -"$signal" -- "-$CHILD_PID" 2>/dev/null || [[ "$signal" == KILL ]]; then
      kill -"$signal" "$CHILD_PID" 2>/dev/null || true
    fi
  fi
  for pid in $pids; do
    kill -"$signal" "$pid" 2>/dev/null || true
  done
}

terminate_child() {
  local sig="$1"
  [[ "$TERMINATING" -eq 1 ]] && return
  if [[ "$LAUNCHING" -eq 1 ]]; then
    [[ -n "$PENDING_SIGNAL" ]] || PENDING_SIGNAL="$sig"
    return
  fi
  TERMINATING=1
  local exit_code=143
  local live_pids="" grace_pid kill_tries=0
  [[ "$sig" == "INT" ]] && exit_code=130
  if [[ -n "$CHILD_PID" ]]; then
    live_pids="$(live_child_pids "")"
    signal_child_tree TERM "$live_pids"
    sleep "$TERM_GRACE_SECONDS" &
    grace_pid=$!
    live_pids="$(live_child_pids "$live_pids")"
    while [[ -n "$live_pids" ]] && kill -0 "$grace_pid" 2>/dev/null; do
      sleep 0.05
      live_pids="$(live_child_pids "$live_pids")"
    done
    kill -TERM "$grace_pid" 2>/dev/null || true
    wait "$grace_pid" 2>/dev/null || true
    while [[ -n "$live_pids" && "$kill_tries" -lt 40 ]]; do
      signal_child_tree KILL "$live_pids"
      sleep 0.05
      live_pids="$(live_child_pids "$live_pids")"
      kill_tries=$((kill_tries + 1))
    done
    wait "$CHILD_PID" 2>/dev/null || true
    CHILD_PID=""
  fi
  emit_report "interrupted (SIG$sig)" "$exit_code"
  write_state_file "interrupted" "$exit_code" "$(iso_utc_now)"
  cleanup
  exit "$exit_code"
}

trap cleanup EXIT
trap 'terminate_child TERM' TERM
trap 'terminate_child INT' INT

usage() {
  cat <<'EOF'
Usage: run_codex.sh [OPTIONS]

Zero-noise wrapper around `codex exec` that isolates MCP/hook logs to a file,
extracts session_id and token usage, and prints only the clean final report (-o).

Options:
  --mode <exec|resume|review>   Execution mode (default: exec)
  --stage <name>                Optional workflow stage for preset lookup:
                                plan | backend | review | trim | imagegen
  --cwd <dir>                   Working directory (default: current directory;
                                in resume mode, omit to keep the session's original cwd)
  --model <name>                Optional model override (defaults to $CODEX_WORKER_MODEL
                                or ~/.codex/config.toml; in review mode also overrides
                                review_model)
  --effort <level>              Reasoning effort: low | medium | high | xhigh | max | ultra
                                (defaults to $CODEX_WORKER_EFFORT if set)
  --sandbox <mode>              exec / resume: read-only | workspace-write | danger-full-access
                                (review mode always enforces read-only)
  --worktree                    exec only: run in a new managed Git worktree
  --add-dir <dir>               exec only: extra writable directory (repeatable)
  --session <id>                resume only (required): session UUID to resume
  --review-flag <flag>          review only (mutually exclusive with --prompt/stdin):
                                --uncommitted | --base <branch> | --commit <sha>
  --out <file>                  Save final message to this file (default: temp file)
  --log <file>                  Save full raw output to this file (default: temp file)
  --prompt <text>               Prompt string (if omitted, reads stdin when available;
                                optional for scoped review mode)
  --label <text>                Optional short task label for monitor panels
  --task <name>                 Optional task/group name for monitor grouping
  --require-git-repo            Do not pass --skip-git-repo-check
  -h, --help                    Show this help
EOF
}

to_abs_raw() {
  local target="$1"
  if [[ "$target" == /* ]]; then
    printf '%s\n' "$target"
  else
    printf '%s/%s\n' "$(pwd -P)" "$target"
  fi
}

resolve_existing_dir() {
  local dir="$1"
  local abs_dir
  abs_dir="$(to_abs_raw "$dir")"
  CDPATH= cd -P -- "$abs_dir" >/dev/null 2>&1 && pwd -P
}

resolve_abs_path() {
  local target="$1"
  local abs_target parent base canonical_parent
  abs_target="$(to_abs_raw "$target")"
  parent="$(dirname -- "$abs_target")"
  base="$(basename -- "$abs_target")"
  if [[ -d "$parent" ]]; then
    canonical_parent="$(resolve_existing_dir "$parent")"
    if [[ "$canonical_parent" == "/" ]]; then
      printf '/%s\n' "$base"
    else
      printf '%s/%s\n' "${canonical_parent%/}" "$base"
    fi
  else
    printf '%s\n' "$abs_target"
  fi
}

resolve_final_path() {
  local path="$1"
  local current link_target parent hops=0
  current="$(resolve_abs_path "$path")"
  while [[ -L "$current" && $hops -lt 16 ]]; do
    link_target="$(readlink -- "$current")"
    if [[ "$link_target" == /* ]]; then
      current="$(resolve_abs_path "$link_target")"
    else
      parent="$(dirname -- "$current")"
      current="$(resolve_abs_path "${parent%/}/$link_target")"
    fi
    hops=$((hops + 1))
  done
  printf '%s\n' "$current"
}

toml_escape_string() {
  local raw="$1"
  raw="${raw//\\/\\\\}"
  raw="${raw//\"/\\\"}"
  printf '%s' "$raw"
}

while [[ $# -gt 0 ]]; do
  case "$1" in
    --mode) MODE="${2:?missing value for --mode}"; shift 2 ;;
    --stage) STAGE="${2:?missing value for --stage}"; shift 2 ;;
    --cwd) CWD="${2:?missing value for --cwd}"; CWD_SET=1; shift 2 ;;
    --model) MODEL="${2:?missing value for --model}"; MODEL_CLI_SET=1; shift 2 ;;
    --effort) EFFORT="${2:?missing value for --effort}"; EFFORT_CLI_SET=1; shift 2 ;;
    --sandbox) SANDBOX="${2:?missing value for --sandbox}"; SANDBOX_SET=1; shift 2 ;;
    --worktree) WORKTREE=1; shift ;;
    --add-dir) ADD_DIRS+=("${2:?missing value for --add-dir}"); shift 2 ;;
    --session)
      SESSION_ID="${2-}"
      uuid_pattern='^[0-9a-fA-F]{8}-[0-9a-fA-F]{4}-[0-9a-fA-F]{4}-[0-9a-fA-F]{4}-[0-9a-fA-F]{12}$'
      if [[ ! "$SESSION_ID" =~ $uuid_pattern ]]; then
        echo "error: invalid --session value '$SESSION_ID' (expected an 8-4-4-4-12 hex UUID)" >&2
        exit 2
      fi
      shift 2
      ;;
    --review-flag)
      if [[ ${#REVIEW_SELECTOR[@]} -gt 0 ]]; then
        echo "error: --review-flag may only be specified once" >&2
        exit 2
      fi
      flag="${2:?missing value for --review-flag}"
      shift 2
      case "$flag" in
        --uncommitted)
          REVIEW_SELECTOR=("--uncommitted")
          ;;
        --base|--commit)
          if [[ $# -lt 1 || -z "$1" || "$1" == -* ]]; then
            echo "error: missing or invalid argument for $flag" >&2
            exit 2
          fi
          REVIEW_SELECTOR=("$flag" "$1")
          shift
          ;;
        *)
          echo "error: unsupported --review-flag '$flag' (expected --uncommitted, --base <branch>, or --commit <sha>)" >&2
          exit 2
          ;;
      esac
      ;;
    --out) OUT_FILE="${2:?missing value for --out}"; OUT_USER_SET=1; shift 2 ;;
    --log) LOG_FILE="${2:?missing value for --log}"; shift 2 ;;
    --prompt) PROMPT="${2:?missing value for --prompt}"; PROMPT_SET=1; shift 2 ;;
    --label) LABEL="${2:?missing value for --label}"; shift 2 ;;
    --task) TASK_NAME="${2:?missing value for --task}"; shift 2 ;;
    --require-git-repo) SKIP_GIT_CHECK=0; shift ;;
    -h|--help) usage; exit 0 ;;
    *) echo "Unknown option: $1" >&2; usage >&2; exit 2 ;;
  esac
done

if ! command -v codex >/dev/null 2>&1; then
  echo "error: codex CLI not found in PATH" >&2
  exit 127
fi

case "$MODE" in
  exec|resume|review) ;;
  *)
    echo "error: unsupported --mode '$MODE' (expected exec, resume, or review)" >&2
    exit 2
    ;;
esac

if [[ -n "$STAGE" ]]; then
  case "$STAGE" in
    plan|backend|review|trim|imagegen) ;;
    *)
      echo "error: unsupported --stage '$STAGE' (expected plan|backend|review|trim|imagegen)" >&2
      exit 2
      ;;
  esac
fi

if [[ "$WORKTREE" -eq 1 && "$MODE" != "exec" ]]; then
  echo "error: --worktree is only supported in --mode exec" >&2
  exit 2
fi

if [[ ${#ADD_DIRS[@]} -gt 0 && "$MODE" != "exec" ]]; then
  echo "error: --add-dir is only supported in --mode exec" >&2
  exit 2
fi

if [[ ${#REVIEW_SELECTOR[@]} -gt 0 && "$MODE" != "review" ]]; then
  echo "error: --review-flag is only supported in --mode review" >&2
  exit 2
fi

if [[ "$MODE" == "resume" ]]; then
  if [[ -z "$SESSION_ID" ]]; then
    echo "error: --session <id> is required for --mode resume (prevents Codex --last from silently starting a new thread when no matching session exists)" >&2
    exit 2
  fi
elif [[ -n "$SESSION_ID" ]]; then
  echo "error: --session is only supported in --mode resume" >&2
  exit 2
fi

TERM_GRACE_MS="${CODEX_WORKER_TERM_GRACE_MS:-3000}"
# Strip leading zeroes before length and base-10 arithmetic checks.
TERM_GRACE_MS="${TERM_GRACE_MS#"${TERM_GRACE_MS%%[!0]*}"}"
TERM_GRACE_MS="${TERM_GRACE_MS:-0}"
if [[ "$TERM_GRACE_MS" == *[!0123456789]* || "${#TERM_GRACE_MS}" -gt 10 ]] ||
   (( TERM_GRACE_MS > 2147483647 )); then
  echo "error: CODEX_WORKER_TERM_GRACE_MS must be an integer from 0 to 2147483647" >&2
  exit 2
fi
printf -v TERM_GRACE_SECONDS '%d.%03d' "$((TERM_GRACE_MS / 1000))" "$((TERM_GRACE_MS % 1000))"

if [[ "$CWD_SET" -eq 1 ]]; then
  CWD_ABS="$(to_abs_raw "$CWD")"
  if [[ ! -d "$CWD_ABS" ]]; then
    echo "error: --cwd directory does not exist: $CWD" >&2
    exit 2
  fi
  CWD="$(resolve_existing_dir "$CWD_ABS")"
else
  CWD="$(pwd -P)"
fi

apply_stage_presets

case "$SANDBOX" in
  read-only|workspace-write|danger-full-access) ;;
  *)
    echo "error: unsupported --sandbox '$SANDBOX' (expected read-only|workspace-write|danger-full-access)" >&2
    exit 2
    ;;
esac

if [[ -n "$EFFORT" ]]; then
  case "$EFFORT" in
    low|medium|high|xhigh|max|ultra) ;;
    *)
      echo "error: unsupported --effort '$EFFORT' (expected low|medium|high|xhigh|max|ultra)" >&2
      exit 2
      ;;
  esac
fi

if [[ -n "$MODEL" && "$MODEL" == *$'\n'* ]]; then
  echo "error: --model cannot contain newlines" >&2
  exit 2
fi

TMP_BASE="${TMPDIR:-/tmp}"
TMP_BASE="${TMP_BASE%/}"
[[ -z "$TMP_BASE" ]] && TMP_BASE="/"
TMP_BASE_ABS="$(to_abs_raw "$TMP_BASE")"
if [[ ! -d "$TMP_BASE_ABS" ]]; then
  echo "error: temporary directory does not exist: $TMP_BASE" >&2
  exit 2
fi
TMP_BASE="$(resolve_existing_dir "$TMP_BASE_ABS")"

# Capture prompt into a temp file to avoid CLI flag injection (e.g. prompts starting with '-')
# and OS argv length limits on large stdin inputs.
PROMPT_FILE="$(mktemp "${TMP_BASE}/codex-prompt.XXXXXX")"
CLEANUP_FILES+=("$PROMPT_FILE")
HAS_PROMPT=0

if [[ "$PROMPT_SET" -eq 1 ]]; then
  printf '%s' "$PROMPT" >"$PROMPT_FILE"
  if [[ -s "$PROMPT_FILE" ]]; then
    HAS_PROMPT=1
  fi
elif [[ ! -t 0 ]]; then
  cat >"$PROMPT_FILE"
  if [[ -s "$PROMPT_FILE" ]]; then
    HAS_PROMPT=1
  fi
fi

if [[ "$MODE" == "review" ]]; then
  if [[ ${#REVIEW_SELECTOR[@]} -gt 0 && "$HAS_PROMPT" -eq 1 ]]; then
    echo "error: codex exec review does not allow combining --review-flag (${REVIEW_SELECTOR[*]}) with a custom prompt; omit --prompt for built-in scoped review, omit --review-flag for custom review instructions, or use --mode exec --sandbox read-only for scoped custom audits" >&2
    exit 2
  fi
  if [[ ${#REVIEW_SELECTOR[@]} -eq 0 && "$HAS_PROMPT" -eq 0 ]]; then
    REVIEW_SELECTOR=("--uncommitted")
  fi
else
  if [[ "$HAS_PROMPT" -eq 0 ]]; then
    echo "error: non-empty --prompt or stdin prompt is required for --mode $MODE" >&2
    exit 2
  fi
fi

if [[ "$OUT_USER_SET" -eq 1 ]]; then
  OUT_ABS="$(to_abs_raw "$OUT_FILE")"
  if [[ -d "$OUT_ABS" ]]; then
    echo "error: --out must be a file path, not a directory: $OUT_FILE" >&2
    exit 2
  fi
  mkdir -p -- "$(dirname -- "$OUT_ABS")"
  OUT_FILE="$(resolve_abs_path "$OUT_ABS")"
  if [[ -d "$OUT_FILE" ]]; then
    echo "error: --out must be a file path, not a directory: $OUT_FILE" >&2
    exit 2
  fi
  RUN_OUT_FILE="$(mktemp "${TMP_BASE}/codex-run-out.XXXXXX")"
  CLEANUP_FILES+=("$RUN_OUT_FILE")
else
  OUT_FILE="$(mktemp "${TMP_BASE}/codex-out.XXXXXX")"
  RUN_OUT_FILE="$OUT_FILE"
fi

LOG_USER_SET=0
if [[ -z "$LOG_FILE" ]]; then
  LOG_FILE="$(mktemp "${TMP_BASE}/codex-log.XXXXXX")"
else
  LOG_USER_SET=1
  LOG_ABS="$(to_abs_raw "$LOG_FILE")"
  if [[ -d "$LOG_ABS" ]]; then
    echo "error: --log must be a file path, not a directory: $LOG_FILE" >&2
    exit 2
  fi
  mkdir -p -- "$(dirname -- "$LOG_ABS")"
  LOG_FILE="$(resolve_abs_path "$LOG_ABS")"
  if [[ -d "$LOG_FILE" ]]; then
    echo "error: --log must be a file path, not a directory: $LOG_FILE" >&2
    exit 2
  fi
fi

# Guard against --out and --log colliding via identical path, symlink (existing or dangling),
# hardlink, or case-insensitive filesystem alias before truncating LOG_FILE.
FINAL_OUT="$(resolve_final_path "$OUT_FILE")"
FINAL_LOG="$(resolve_final_path "$LOG_FILE")"
if [[ "$OUT_FILE" == "$LOG_FILE" || "$FINAL_OUT" == "$FINAL_LOG" ]]; then
  echo "error: --out and --log must point to different files ($FINAL_OUT)" >&2
  exit 2
fi
if [[ -e "$OUT_FILE" && -e "$LOG_FILE" && "$OUT_FILE" -ef "$LOG_FILE" ]]; then
  echo "error: --out and --log resolve to the same file ($OUT_FILE)" >&2
  exit 2
fi
if [[ "$LOG_USER_SET" -eq 1 && ! -e "$LOG_FILE" && ! -L "$LOG_FILE" ]]; then
  : >"$LOG_FILE"
  if [[ -e "$OUT_FILE" && "$OUT_FILE" -ef "$LOG_FILE" ]]; then
    rm -f -- "$LOG_FILE"
    echo "error: --out and --log resolve to the same file on this filesystem ($OUT_FILE)" >&2
    exit 2
  fi
fi

COMMON_OPTS=()
[[ "$SKIP_GIT_CHECK" -eq 1 ]] && COMMON_OPTS+=(--skip-git-repo-check)
COMMON_OPTS+=(-o "$RUN_OUT_FILE")
[[ -n "$MODEL" ]] && COMMON_OPTS+=(-m "$MODEL")
[[ -n "$EFFORT" ]] && COMMON_OPTS+=(-c "model_reasoning_effort=\"$EFFORT\"")

CMD=(codex exec --color never)

case "$MODE" in
  exec)
    CMD+=("${COMMON_OPTS[@]}" -s "$SANDBOX" -C "$CWD")
    [[ "$WORKTREE" -eq 1 ]] && CMD+=(--worktree)
    if [[ ${#ADD_DIRS[@]} -gt 0 ]]; then
      for d in "${ADD_DIRS[@]}"; do
        CMD+=(--add-dir "$(resolve_abs_path "$d")")
      done
    fi
    CMD+=(-)
    ;;
  resume)
    [[ "$CWD_SET" -eq 1 ]] && CMD+=(-C "$CWD")
    [[ "$SANDBOX_SET" -eq 1 ]] && CMD+=(-s "$SANDBOX")
    CMD+=(resume "${COMMON_OPTS[@]}" "$SESSION_ID" -)
    ;;
  review)
    # Enforce strict read-only sandbox before subcommand so user config cannot grant write access.
    CMD+=(-s read-only review "${COMMON_OPTS[@]}")
    # Override review_model too when --model is specified so local config cannot silently escalate tiers.
    if [[ -n "$MODEL" ]]; then
      ESCAPED_MODEL="$(toml_escape_string "$MODEL")"
      CMD+=(-c "review_model=\"$ESCAPED_MODEL\"")
    fi
    if [[ ${#REVIEW_SELECTOR[@]} -gt 0 ]]; then
      CMD+=("${REVIEW_SELECTOR[@]}")
    fi
    if [[ "$HAS_PROMPT" -eq 1 ]]; then
      CMD+=(-)
    fi
    ;;
esac

if command -v setsid >/dev/null 2>&1; then
  CMD=(setsid "${CMD[@]}")
  CHILD_ISOLATED=1
elif command -v perl >/dev/null 2>&1; then
  CMD=(perl -e 'use POSIX qw(setsid); setsid() or die $!; exec @ARGV' "${CMD[@]}")
  CHILD_ISOLATED=1
elif command -v python3 >/dev/null 2>&1; then
  CMD=(python3 -c 'import os,sys; os.setsid(); os.execvp(sys.argv[1], sys.argv[1:])' "${CMD[@]}")
  CHILD_ISOLATED=1
fi

CHILD_STDIN=/dev/null
[[ "$HAS_PROMPT" -eq 1 ]] && CHILD_STDIN="$PROMPT_FILE"
init_state_tracking
# With job control off, the launch subshell inherits our PGID. It can become a session
# leader in place, so setsid does not fork and $! identifies both the child and its PGID.
set +m
LOG_READY=1
LAUNCHING=1
(
  CDPATH= cd -P -- "$CWD" && export CODEX_WORKER_ACTIVE=1 && exec "${CMD[@]}"
) <"$CHILD_STDIN" >"$LOG_FILE" 2>&1 &
CHILD_PID=$!
LAUNCHING=0
[[ -z "$PENDING_SIGNAL" ]] || terminate_child "$PENDING_SIGNAL"
write_state_file "running" "" ""
if wait "$CHILD_PID"; then
  EXIT_CODE=0
else
  EXIT_CODE=$?
fi
CHILD_PID=""

if [[ "$OUT_USER_SET" -eq 1 && $EXIT_CODE -eq 0 && -s "$RUN_OUT_FILE" ]]; then
  cp -- "$RUN_OUT_FILE" "$OUT_FILE"
fi

FINAL_STATUS="$([[ $EXIT_CODE -eq 0 ]] && echo "ok" || echo "failed")"
emit_report "$FINAL_STATUS" "$EXIT_CODE"
write_state_file "$FINAL_STATUS" "$EXIT_CODE" "$(iso_utc_now)"

if [[ $EXIT_CODE -ne 0 ]]; then
  exit "$EXIT_CODE"
fi
