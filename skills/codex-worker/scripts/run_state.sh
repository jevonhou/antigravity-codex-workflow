#!/usr/bin/env bash
# Sourced by run_codex.sh. Record run metadata and deliver the final report.

FAILURE_REASON=""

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
  if command -v perl >/dev/null 2>&1; then
    printf '%s' "$raw" | perl -CSD -e '
      my $max = shift @ARGV;
      local $/;
      my $s = <STDIN>;
      $s = "" unless defined $s;
      $s =~ s/[\x00-\x1f\x7f]+/ /g;
      $s =~ s/^\s+|\s+$//g;
      $s =~ s/\s+/ /g;
      if (length($s) > $max) {
        $s = substr($s, 0, $max - 1) . "\x{2026}";
      }
      print $s;
    ' "$max_len"
    return
  fi
  if command -v python3 >/dev/null 2>&1; then
    printf '%s' "$raw" | python3 -c '
import re, sys
m = int(sys.argv[1])
s = sys.stdin.buffer.read().decode("utf-8", "replace")
s = re.sub(r"[\x00-\x1f\x7f]+", " ", s)
s = re.sub(r"\s+", " ", s).strip()
if len(s) > m:
    s = s[: max(0, m - 1)] + "\u2026"
sys.stdout.write(s)
' "$max_len"
    return
  fi
  if command -v node >/dev/null 2>&1; then
    printf '%s' "$raw" | node -e '
const fs = require("fs");
const m = Number(process.argv[1]) || 120;
let s = fs.readFileSync(0, "utf8").replace(/[\x00-\x1f\x7f]+/g, " ").replace(/\s+/g, " ").trim();
const chars = Array.from(s);
if (chars.length > m) s = chars.slice(0, Math.max(0, m - 1)).join("") + "\u2026";
process.stdout.write(s);
' "$max_len"
    return
  fi
  raw="$(printf '%s' "$raw" | LC_ALL=C tr '\r\n\t' '   ' | LC_ALL=C tr -cd '[:print:]\200-\377' | LC_ALL=C sed -E 's/^[[:space:]]+//; s/[[:space:]]+$//; s/[[:space:]]+/ /g')"
  if [[ ${#raw} -gt $max_len ]]; then
    raw="${raw:0:$((max_len - 1))}"
    # Trim only an incomplete trailing UTF-8 sequence (trailing 0x80..0xBF continuation bytes + lead byte).
    while [[ -n "$raw" ]]; do
      local last_hex=""
      last_hex="$(printf '%s' "${raw:${#raw}-1:1}" | LC_ALL=C od -An -tx1 | tr -d ' \n')"
      [[ -n "$last_hex" ]] || break
      local b=$((16#$last_hex))
      if [[ $b -ge 128 && $b -le 191 ]]; then
        raw="${raw%?}"
      elif [[ $b -ge 192 ]]; then
        raw="${raw%?}"
        break
      else
        break
      fi
    done
    raw="${raw}…"
  fi
  printf '%s' "$raw"
}

hash_file_sha256_short() {
  local target="$1"
  [[ -n "$target" && -f "$target" && -s "$target" ]] || return 0
  if command -v shasum >/dev/null 2>&1; then
    shasum -a 256 -- "$target" 2>/dev/null | awk '{ print substr($1, 1, 16) }' || true
  elif command -v sha256sum >/dev/null 2>&1; then
    sha256sum -- "$target" 2>/dev/null | awk '{ print substr($1, 1, 16) }' || true
  elif command -v openssl >/dev/null 2>&1; then
    openssl dgst -sha256 "$target" 2>/dev/null | awk '{ print substr($NF, 1, 16) }' || true
  fi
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

init_state_tracking() {
  local requested_dir="$STATE_DIR"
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
  WRAPPER_START_TIME="$(LC_ALL=C TZ=UTC ps -p "$$" -o lstart= 2>/dev/null | sed -E 's/^[[:space:]]+//; s/[[:space:]]+$//; s/[[:space:]]+/ /g' || true)"
  if [[ -n "$WRAPPER_START_TIME" ]]; then
    WRAPPER_START_TIME="${WRAPPER_START_TIME} UTC"
  fi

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

  local project_path="" state_cwd="${REPORT_CWD:-$EXEC_CWD}"
  if [[ -n "$ISOLATED_DIR" ]]; then project_path="$CWD"; fi
  # A running resume must never attribute the session to the caller's project.
  if [[ "$MODE" == resume && "$CWD_SET" -eq 0 ]]; then
    project_path="$SESSION_PROJECT_PATH"
    if [[ "$REPORT_CWD" != /* ]]; then state_cwd="${SESSION_EXEC_CWD:-$SESSION_CWD}"; fi
  fi
  local state_session="${EXTRACTED_SESSION:-$SESSION_ID}"
  local state_sandbox="$SANDBOX"
  if [[ "$MODE" == "review" ]]; then
    state_sandbox="read-only"
  elif [[ "$MODE" == "resume" && "$SANDBOX_SET" -eq 0 ]]; then
    state_sandbox=""
  fi
  local state_out_file=""
  if [[ -s "$SAVED_REPORT" ]]; then state_out_file="$SAVED_REPORT"; fi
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
    review_state_json
    printf '  "role": "%s",\n' "$ROLE"
    printf '  "roleSource": "%s",\n' "$(json_escape "$ROLE_SOURCE")"
    printf '  "presetSource": "%s",\n' "$(json_escape "$PRESET_SOURCE")"
    printf '  "model": "%s",\n' "$(json_escape "$MODEL")"
    printf '  "effort": "%s",\n' "$(json_escape "$EFFORT")"
    printf '  "sandbox": "%s",\n' "$(json_escape "$state_sandbox")"
    printf '  "projectPath": "%s",\n' "$(json_escape "$project_path")"
    printf '  "cwd": "%s",\n' "$(json_escape "$state_cwd")"
    printf '  "promptPreview": "%s",\n' "$(json_escape "$PROMPT_PREVIEW")"
    printf '  "wrapperPid": %s,\n' "$$"
    printf '  "wrapperStartTime": "%s",\n' "$(json_escape "$WRAPPER_START_TIME")"
    printf '  "childPid": %s,\n' "$child_pid_json"
    printf '  "logFile": "%s",\n' "$(json_escape "$LOG_FILE")"
    printf '  "outFile": "%s",\n' "$(json_escape "$state_out_file")"
    printf '  "outHash": "%s",\n' "$(json_escape "${OUT_HASH:-}")"
    printf '  "sessionId": "%s",\n' "$(json_escape "$state_session")"
    printf '  "tokensUsed": %s,\n' "$tokens_json"
    printf '  "status": "%s",\n' "$(json_escape "$run_status")"
    printf '  "failureReason": "%s",\n' "$FAILURE_REASON"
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

# Keep these patterns in sync with detectFailureReason in mcp/log-parser.mjs.
log_has_quota_error() (
  shopt -s nocasematch
  local LC_ALL=C raw line in_content=0 collecting=0 diagnostic="" json
  local -a lines=() bare=()
  local quota='usage_limit_reached|insufficient_quota|rate_limit_exceeded|exceeded your current quota|(hit|reached) your usage limit|usage limit has been reached|billing hard limit|rate limit (reached|exceeded)'
  local rate='429 too many requests|http 429|status( code)?( +|:[[:space:]]*)429'
  local signal="(^|[^[:alnum:]_])($quota|$rate)([^[:alnum:]_]|$)"
  local noise='^[[:space:]]*($|\[(mcp|hook)-noise\]|hook:|codex_models_manager|rmcp::|[0-9]{4}-[0-9]{2}-[0-9]{2}T[^[:space:]]+[[:space:]]+(ERROR|WARN|INFO|DEBUG)[[:space:]]+(codex_|rmcp::))'
  local resume='^(thinking|codex|tokens used)$'
  local content='^((user|exec)$|(file update|apply patch|diff)( |$)|patch: completed|@@ )'
  local mcp='(^|[^[:alnum:]_])r?mcp([^[:alnum:]]|$)'
  local prefix='^((api|openai|codex) )?(error|fatal):'
  local error_json='^\{[[:space:]]*($|"(error|code|type|message|status)"[[:space:]]*:)'
  local message_json='^\{[[:space:]]*"message"[[:space:]]*:'
  local detail='^(\{?[[:space:]]*"(error|type|code|message|status)"[[:space:]]*:|(details?|message|code|type|status( code)?|body|caused by):)'
  local source='^([+#*/>|-]|(const|let|var|return|throw|assert|expect|test|it|assertionerror|expected|received)[^[:alnum:]_]|[0-9]+[[:space:]]*[:|])'
  source+="|[={\"\`]|[[:alnum:]_]\\(|(^|[^[:alnum:]_])'"
  # Match MAX_TAIL_LINES after noise filtering. A full window may start inside tool output.
  while IFS= read -r raw || [[ -n "$raw" ]]; do
    lines+=("$raw")
  done < <(grep -aEiv -- "$noise" "$LOG_FILE" | tail -n 60)
  [[ "${#lines[@]}" -gt 0 ]] || return 1
  [[ "${#lines[@]}" -lt 60 ]] || in_content=1
  for raw in "${lines[@]}"; do
    line="${raw#"${raw%%[![:space:]]*}"}"
    line="${line%"${line##*[![:space:]]}"}"
    if [[ "$line" =~ $resume || "$line" =~ $content ]]; then
      in_content=0
      [[ "$line" =~ $content ]] && in_content=1
      diagnostic=""
      collecting=0
      bare=()
      continue
    fi
    if [[ "$line" =~ $mcp ]]; then
      in_content=1
      collecting=0
      continue
    fi

    # A CLI error may follow tool output directly. JSON in the output itself is untrusted.
    json=0
    if [[ "$in_content" -eq 0 && "$raw" =~ $error_json ]]; then
      # A message object directly below an open error belongs to that error.
      [[ "$collecting" -eq 1 && "$raw" =~ $message_json ]] || json=1
    fi
    if [[ "$raw" =~ $prefix || "$json" -eq 1 ]]; then
      in_content=0
      diagnostic="$line"
    elif [[ "$collecting" -eq 1 && ( "$line" == '{' || "$line" =~ $detail ||
            ( ( "$raw" =~ ^[[:space:]] || "$diagnostic" == *: ) && ! "$line" =~ $source ) ) ]]; then
      diagnostic+=$'\n'"$line"
    else
      collecting=0
      if [[ "$in_content" -eq 0 && -z "$diagnostic" && ! "$line" =~ $source ]]; then
        bare+=("$line")
        if [[ "${#bare[@]}" -gt 5 ]]; then bare=("${bare[@]:1}"); fi
      fi
      continue
    fi
    collecting=1
    [[ "$line" == *'}' ]] && collecting=0
  done
  local IFS=$'\n'
  [[ "${diagnostic:-${bare[*]:-}}" =~ $signal ]]
)

extract_log_metadata() {
  EXTRACTED_SESSION=""
  EXTRACTED_TOKENS=""
  FAILURE_REASON=""
  local extracted_workdir=""
  REPORT_CWD="${EXEC_CWD:-${CWD:-$(pwd -P)}}"

  if [[ "$LOG_READY" -eq 1 && -f "$LOG_FILE" ]]; then
    if [[ "$TERMINATING" -eq 0 && "$FINAL_STATUS" == failed && "$CODEX_EXIT_CODE" -ne 0 ]] && log_has_quota_error; then
      FAILURE_REASON="quota"
    fi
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

deliver_report() {
  OUT_HASH=""
  if [[ "$EXIT_CODE" -eq 0 && "$OUT_USER_SET" -eq 1 ]]; then
    if [[ -s "$RUN_OUT_FILE" && ! -d "$OUT_FILE" ]] &&
       cp -- "$RUN_OUT_FILE" "$OUT_FILE" && [[ -f "$OUT_FILE" && -s "$OUT_FILE" ]]; then
      SAVED_REPORT="$OUT_FILE"
      OUT_HASH="$(hash_file_sha256_short "$RUN_OUT_FILE" || true)"
    else
      echo "error: failed to deliver report to --out $OUT_FILE" >&2
      SAVED_REPORT="$RUN_OUT_FILE"
      EXIT_CODE=1
    fi
  elif [[ "$EXIT_CODE" -eq 0 && -f "$OUT_FILE" && -s "$OUT_FILE" ]]; then
    OUT_HASH="$(hash_file_sha256_short "$OUT_FILE" || true)"
  fi
}

emit_report() {
  local status_label="$1"
  local exit_code="$2"
  local git_dirty=""

  local extracted_session="$EXTRACTED_SESSION"
  local tokens_used="$EXTRACTED_TOKENS"
  local report_cwd="$REPORT_CWD"

  echo "status: $status_label (exit $exit_code)"
  if [[ "$status_label" == failed && "$FAILURE_REASON" == quota ]]; then
    echo "failure_reason: quota"
    echo "fallback_hint: Codex quota/rate limit reached — do not retry blindly; switch to solo (--set-role solo, or --set-role solo --scope project --cwd <repo> if a project override exists) or use a fresh zero-context read-only subagent, then optionally invoke Codex via --role standard once quota resets."
  fi
  echo "mode: $MODE"
  report_review
  printf 'role: %s (%s)\n' "$ROLE" "$ROLE_SOURCE"
  [[ -n "$PRESET_SOURCE" ]] && echo "preset: $PRESET_SOURCE"
  echo "cwd: $report_cwd"
  [[ -n "$ISOLATED_DIR" ]] && echo "project_cwd: $CWD"
  [[ -n "$extracted_session" ]] && echo "session_id: $extracted_session"
  [[ -n "$tokens_used" ]] && echo "tokens_used: $tokens_used"
  [[ -n "$LOG_FILE" ]] && echo "log_file: $LOG_FILE"
  [[ -s "$SAVED_REPORT" ]] && echo "out_file: $SAVED_REPORT"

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
