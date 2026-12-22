#!/usr/bin/env bash
set -euo pipefail

cleanup() {
  if [[ -n "$PROMPT_FILE" ]]; then rm -f -- "$PROMPT_FILE"; fi
  if [[ -n "$RUN_OUT_FILE" && "$RUN_OUT_FILE" != "$SAVED_REPORT" ]]; then
    rm -f -- "$RUN_OUT_FILE"
  fi
}

is_disabled_flag() {
  case "$1" in
    ""|[Oo][Ff][Ff]|[Nn][Oo][Nn][Ee]|0) return 0 ;;
    *) return 1 ;;
  esac
}

trim_env() {
  local value="$1"
  value="${value#"${value%%[![:space:]]*}"}"
  printf '%s' "${value%"${value##*[![:space:]]}"}"
}

resolve_state_root_dir() {
  local requested_dir="" xdg="" home=""
  if [[ "${CODEX_WORKER_STATE_DIR+x}" == "x" ]]; then
    requested_dir="$(trim_env "$CODEX_WORKER_STATE_DIR")"
  else
    xdg="$(trim_env "${XDG_STATE_HOME:-}")"
    home="$(trim_env "${HOME:-}")"
    if [[ -n "$xdg" ]]; then
      requested_dir="${xdg%/}/codex-worker/runs"
    elif [[ -n "$home" ]]; then
      requested_dir="${home%/}/.local/state/codex-worker/runs"
    fi
  fi
  if is_disabled_flag "$requested_dir"; then
    return 0
  fi
  normalize_role_path "$(to_abs_raw "$requested_dir")"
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

role_error() {
  printf 'error: %s\n' "$1" >&2
  exit 2
}

validate_sandbox() {
  case "$1" in
    read-only|workspace-write|danger-full-access) ;;
    *)
      echo "error: unsupported $2 '$1' (expected read-only|workspace-write|danger-full-access)" >&2
      exit 2
      ;;
  esac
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
      if kill -0 -- "-$CHILD_PID" 2>/dev/null || kill -0 "$CHILD_PID" 2>/dev/null; then
        printf '%s\n' "$CHILD_PID"
      fi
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
  if [[ "$IS_REVIEW" -eq 1 ]]; then clear_review_verdict; fi
  extract_log_metadata
  write_state_file "interrupted" "$exit_code" "$(iso_utc_now)"
  emit_report "interrupted (SIG$sig)" "$exit_code"
  exit "$exit_code"
}

usage() {
  cat <<'EOF'
Usage: run_codex.sh [OPTIONS]

Zero-noise wrapper around `codex exec` that isolates MCP/hook logs to a file,
extracts session_id and token usage, and prints only the clean final report (-o).

Options:
  --mode <exec|resume|review>   Execution mode (default: exec)
  --stage <name>                Optional workflow stage for preset lookup:
                                plan | frontend | backend | review | trim | imagegen
  --milestone <id>              Track reviews per project and milestone ([A-Za-z0-9._:-]+)
  --review-round <1|2>          Review round (default: next round for this milestone)
  --reset-review-round          Reset --milestone only with explicit user authorization.
                                Use alone to reset, or with a review to restart at Round 1.
  --role <profile>              Override role for this run only (standard, swapped,
                                supervisor, codex-lead). solo blocks Codex.
  --get-role                    Show the effective role and disk revision
  --get-design-director         Show the default design director and its source
  --set-role <profile>          Persist a role, including solo
  --swap-role                   Swap standard/swapped or supervisor/codex-lead, or exit solo to standard
  --clear-role                  Remove the project override
  --scope <global|project>      Target for set/swap (default: global)
  --cwd <dir>                   Project directory (default: current directory;
                                in resume mode, omit to keep the session's original cwd)
  --isolated-dir <dir>          exec only: launch Codex here, keeping --cwd as the project
                                for roles.v1.tsv, presets.json and Codex Monitor grouping.
  --model <name>                Optional model override (defaults to $CODEX_WORKER_MODEL
                                or ~/.codex/config.toml; in review mode also overrides
                                review_model)
  --effort <level>              Reasoning effort: low | medium | high | xhigh | max | ultra
                                (defaults to $CODEX_WORKER_EFFORT if set)
  --sandbox <mode>              exec / resume: read-only | workspace-write | danger-full-access
                                exec defaults to $CODEX_WORKER_SANDBOX or workspace-write.
                                For exec --stage plan|review, only --sandbox can
                                override the read-only default.
                                Review mode always enforces read-only.
                                Resume omits -s unless --sandbox is explicit.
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

# Parse the entire run before launching Codex. An in-place update during wait
# must not make Bash resume reading at a stale offset in the script.
main() {
  if [[ "${CODEX_WORKER_ACTIVE:-0}" == "1" ]]; then
    echo "error: nested run_codex.sh invocation is not allowed (CODEX_WORKER_ACTIVE=1)" >&2
    exit 2
  fi

  MODE="exec"
  CWD=""
  CWD_SET=0
  ISOLATED_DIR=""
  local isolated_arg=""
  MODEL=""
  MODEL_CLI_SET=0
  EFFORT=""
  EFFORT_CLI_SET=0
  STAGE=""
  EFFECTIVE_STAGE=""
  PRESET_SOURCE=""
  ROLE_ACTION=""
  ROLE_SCOPE=""
  ROLE_VALUE=""
  ROLE=""
  ROLE_SOURCE=""
  ROLE_PROJECT=""
  ROLE_FILE=""
  ROLE_GLOBAL=""
  ROLE_REVISION=0
  ROLE_DIRS=()
  ROLE_VALUES=()
  SANDBOX=""
  SANDBOX_SET=0
  WORKTREE=0
  SKIP_GIT_CHECK=1
  SESSION_ID=""
  SESSION_CWD=""
  REVIEW_SELECTOR=()
  init_review_state
  RUN_OUT_FILE=""
  SAVED_REPORT=""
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
  PROMPT_FILE=""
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

  trap cleanup EXIT
  trap 'terminate_child TERM' TERM
  trap 'terminate_child INT' INT

  while [[ $# -gt 0 ]]; do
    case "$1" in
      --mode) MODE="${2:?missing value for --mode}"; shift 2 ;;
      --get-role|--set-role|--swap-role|--clear-role|--get-design-director)
        [[ -z "$ROLE_ACTION" ]] || role_error "specify only one role operation"
        ROLE_ACTION="$1"
        if [[ "$1" == --set-role ]]; then
          ROLE_VALUE="${2:?missing value for --set-role}"
          shift
        fi
        shift ;;
      --scope) ROLE_SCOPE="${2:?missing value for --scope}"; shift 2 ;;
      --role) ROLE="${2:?missing value for --role}"; shift 2 ;;
      --stage) STAGE="${2:?missing value for --stage}"; shift 2 ;;
      --milestone) validate_milestone "${2-}"; MILESTONE="$2"; shift 2 ;;
      --review-round) set_review_round "${2-}"; shift 2 ;;
      --reset-review-round) RESET_REVIEW=1; shift ;;
      --cwd) CWD="${2:?missing value for --cwd}"; CWD_SET=1; shift 2 ;;
      --isolated-dir)
        [[ -n "${2-}" ]] || role_error "missing value for --isolated-dir"
        isolated_arg="$2"
        shift 2 ;;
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

  check_role_path "$CWD" --cwd
  if [[ "$CWD_SET" -eq 1 ]]; then
    CWD_ABS="$(to_abs_raw "$CWD")"
    if [[ -n "$ROLE_ACTION" ]]; then
      CWD="$(normalize_role_path "$CWD_ABS")"
    elif [[ ! -d "$CWD_ABS" ]]; then
      echo "error: --cwd directory does not exist: $CWD" >&2
      exit 2
    else
      CWD="$(resolve_existing_dir "$CWD_ABS")"
    fi
  else
    CWD="$(pwd -P)"
  fi
  check_role_path "$CWD" --cwd

  # Resume without --cwd belongs to the saved session, not the caller's project.
  LOOKUP_CWD="$CWD"
  if [[ "$MODE" == resume && "$CWD_SET" -eq 0 ]]; then LOOKUP_CWD=""; fi

  STATE_DIR="$(resolve_state_root_dir)"
  if [[ -n "$ROLE_ACTION" || ( "$RESET_REVIEW" -eq 1 && "$MODE" != review && "$STAGE" != review ) ]]; then
    [[ -z "$isolated_arg" ]] || role_error "--isolated-dir conflicts with role operations and standalone --reset-review-round"
    # Standalone reset exits here. Validate conflicting review flags before any management write.
    prepare_review
    role_command
    exit 0
  fi
  if [[ -n "$isolated_arg" ]]; then
    [[ "$MODE" == exec ]] || role_error "--isolated-dir is only supported in --mode exec"
    [[ "$WORKTREE" -eq 0 ]] || role_error "--isolated-dir and --worktree are mutually exclusive"
    check_role_path "$isolated_arg" --isolated-dir
    ISOLATED_DIR="$(
      resolve_existing_dir "$isolated_arg" || role_error "--isolated-dir directory does not exist: $isolated_arg"
      # Check the physical symlink target before command substitution strips trailing newlines.
      check_role_path "$PWD" --isolated-dir
    )"
  fi
  EXEC_CWD="${ISOLATED_DIR:-$CWD}"
  resolve_run_role
  prepare_review

  CODEX_WORKER_SANDBOX="$(trim_env "${CODEX_WORKER_SANDBOX:-}")"
  if [[ -n "$CODEX_WORKER_SANDBOX" ]]; then
    validate_sandbox "$CODEX_WORKER_SANDBOX" CODEX_WORKER_SANDBOX
  fi
  if [[ "$SANDBOX_SET" -eq 1 ]]; then
    validate_sandbox "$SANDBOX" --sandbox
  elif [[ "$MODE" == exec ]]; then
    case "$STAGE" in
      plan|review) SANDBOX="read-only" ;;
      *) SANDBOX="${CODEX_WORKER_SANDBOX:-workspace-write}" ;;
    esac
  fi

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
      plan|frontend|backend|review|trim|imagegen) ;;
      *)
        echo "error: unsupported --stage '$STAGE' (expected plan|frontend|backend|review|trim|imagegen)" >&2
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

  apply_stage_presets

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
  else
    OUT_FILE="$(mktemp "${TMP_BASE}/codex-out.XXXXXX")"
    RUN_OUT_FILE="$OUT_FILE"
    SAVED_REPORT="$OUT_FILE"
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
  guard_review_file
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
      CMD+=("${COMMON_OPTS[@]}" -s "$SANDBOX" -C "$EXEC_CWD")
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
    CDPATH= cd -P -- "$EXEC_CWD" && export CODEX_WORKER_ACTIVE=1 && exec "${CMD[@]}"
  ) <"$CHILD_STDIN" >"$LOG_FILE" 2>&1 &
  CHILD_PID=$!
  LAUNCHING=0
  [[ -z "$PENDING_SIGNAL" ]] || terminate_child "$PENDING_SIGNAL"
  write_state_file "running" "" ""
  if wait "$CHILD_PID"; then
    CODEX_EXIT_CODE=0
  else
    CODEX_EXIT_CODE=$?
  fi
  CHILD_PID=""

  EXIT_CODE="$CODEX_EXIT_CODE"
  deliver_report
  finish_review
  FINAL_STATUS="$([[ $EXIT_CODE -eq 0 ]] && echo "ok" || echo "failed")"
  extract_log_metadata
  write_state_file "$FINAL_STATUS" "$EXIT_CODE" "$(iso_utc_now)"
  emit_report "$FINAL_STATUS" "$EXIT_CODE"

  exit "$EXIT_CODE"
}

WRAPPER_PATH="$(resolve_final_path "${BASH_SOURCE[0]}")"
source "${WRAPPER_PATH%/*}/review_state.sh"
source "${WRAPPER_PATH%/*}/worker_prefs.sh"
source "${WRAPPER_PATH%/*}/role_policy.sh"
source "${WRAPPER_PATH%/*}/run_state.sh"
main "$@"
