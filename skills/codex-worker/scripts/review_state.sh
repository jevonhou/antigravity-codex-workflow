#!/usr/bin/env bash
# Sourced by run_codex.sh before main. All review code must be loaded before launch.

init_review_state() {
  IS_REVIEW=0
  MILESTONE=""
  REVIEW_ROUND=""
  RESET_REVIEW=0
  REVIEW_FILE=""
  COMPLETED_ROUND=""
  REVIEW_VERDICT=""
}

# Shared TSV locks for role updates, milestone runs and the reviews snapshot.
# BSD and GNU stat use different flags.
state_lock_stale() {
  local stamp
  stamp="$(stat -c %Y "$1" 2>/dev/null || stat -f %m "$1" 2>/dev/null)" || return 1
  (( $(date +%s) - stamp > 10 ))
}

cleanup_state_lock() {
  if [[ -n "$LOCK_TMP" ]]; then rm -f -- "$LOCK_TMP"; fi
  # Remove only our marker. A new nonempty lock is safe from rmdir.
  if [[ -f "$LOCK_DIR/pid-$$" ]]; then
    rm -f -- "$LOCK_DIR/pid-$$"
    rmdir -- "$LOCK_DIR" 2>/dev/null || true
  fi
  rm -f -- "$LOCK_CANDIDATE/pid-$$"
  rmdir -- "$LOCK_CANDIDATE" "$LOCK_STAGE" 2>/dev/null || true
}

acquire_state_lock() {
  local lock="$1" entry pid attempt=0
  LOCK_DIR="$lock"
  LOCK_TMP=""
  LOCK_STAGE="$(mktemp -d "$lock.$$.XXXXXX")" || role_error "cannot stage $2 lock"
  LOCK_CANDIDATE="$LOCK_STAGE/${lock##*/}"
  trap cleanup_state_lock EXIT
  mkdir -- "$LOCK_CANDIDATE" || role_error "cannot create $2 lock"
  : > "$LOCK_CANDIDATE/pid-$$" || role_error "cannot mark $2 lock"
  # Give mv the PARENT, never the lock. The candidate already has the final
  # basename, so mv calls rename(candidate, lock) even under contention.
  until mv -f -- "$LOCK_CANDIDATE" "${lock%/*}/" 2>/dev/null; do
    if [[ -d "$lock" && ! -L "$lock" ]] && state_lock_stale "$lock"; then
      for entry in "$lock"/pid-*; do
        [[ -f "$entry" ]] && state_lock_stale "$entry" || continue
        pid="${entry##*/pid-}"
        [[ "$pid" =~ ^[0-9]+$ ]] || continue
        if kill -0 "$pid" 2>/dev/null; then continue; fi
        rm -f -- "$entry"
      done
    fi
    attempt=$((attempt + 1))
    [[ "$attempt" -lt 100 ]] || role_error "timed out waiting for $2 lock"
    sleep 0.02
  done
}

validate_milestone() {
  local LC_ALL=C
  [[ "$1" =~ ^[A-Za-z0-9._:-]+$ ]] || role_error "invalid --milestone (expected [A-Za-z0-9._:-]+)"
}

set_review_round() {
  case "$1" in
    1|2) REVIEW_ROUND="$1" ;;
    *) review_stop "Invalid --review-round (expected 1 or 2)." ;;
  esac
}

review_stop() {
  printf 'error: %s Stop at the two-round limit. Never start Round 3 automatically. Ask the user to decide before continuing or starting a new milestone.\n' "$1" >&2
  exit 4
}

# TSV: physical project root, milestone, completed round, target fingerprint, verdict.
# Read one snapshot and retain other keys verbatim for an atomic replacement.
read_reviews() {
  local LC_ALL=C data="" line
  local row_re=$'^(/[^\t]*)\t([A-Za-z0-9._:-]+)\t([1-9][0-9]*)\t([^\t]+)\t(PASS|BLOCK|UNKNOWN)$'
  COMPLETED_ROUND=""
  [[ ! -L "$REVIEW_FILE" ]] || role_error "unexpected symlink for reviews.v1.tsv"
  [[ -e "$REVIEW_FILE" ]] || return 0
  [[ -f "$REVIEW_FILE" && -r "$REVIEW_FILE" ]] || role_error "cannot read reviews.v1.tsv"
  if IFS= read -r -d '' data < "$REVIEW_FILE"; then role_error "invalid NUL byte in reviews.v1.tsv"; fi
  [[ -n "$data" ]] || return 0
  while IFS= read -r line || [[ -n "$line" ]]; do
    [[ "$line" =~ $row_re ]] || role_error "invalid reviews.v1.tsv row"
    if [[ "${BASH_REMATCH[1]}" == "$REVIEW_PROJECT" && "${BASH_REMATCH[2]}" == "$MILESTONE" ]]; then
      COMPLETED_ROUND="${BASH_REMATCH[3]}"
    else
      printf '%s\n' "$line" || return 1
    fi
  done <<< "${data%$'\n'}"
}

# Keep the per-milestone lock across the run. Serialize only the short shared file update.
write_review() (
  umask 077
  acquire_state_lock "$REVIEW_FILE.lock" reviews
  # Called in a conditional, so Bash disables errexit even in this subshell.
  LOCK_TMP="$(mktemp "$REVIEW_FILE.tmp.XXXXXX")" || exit 1
  read_reviews > "$LOCK_TMP" || exit 1
  if [[ -n "$REVIEW_VERDICT" ]]; then
    printf '%s\t%s\t%s\t%s\t%s\n' "$REVIEW_PROJECT" "$MILESTONE" "$REVIEW_ROUND" "$TARGET_FINGERPRINT" "$REVIEW_VERDICT" >> "$LOCK_TMP" || exit 1
  fi
  mv -f -- "$LOCK_TMP" "$REVIEW_FILE"
)

prepare_review() {
  if [[ -n "$STATE_DIR" ]]; then REVIEW_FILE="${STATE_DIR%/}/reviews.v1.tsv"; fi
  if [[ "$STAGE" == review || "$MODE" == review ]]; then IS_REVIEW=1; fi
  if [[ -n "$REVIEW_ROUND" && ( "$IS_REVIEW" -eq 0 || -n "$ROLE_ACTION" ) ]]; then
    role_error "--review-round requires --stage review or --mode review"
  fi
  if [[ "$RESET_REVIEW" -eq 1 ]]; then
    [[ -n "$MILESTONE" ]] || role_error "--reset-review-round requires --milestone"
    [[ -z "$ROLE_ACTION" ]] || role_error "--reset-review-round conflicts with role operations"
    if [[ "$IS_REVIEW" -eq 0 && ( -n "$STAGE" || "$MODE" != exec || "$PROMPT_SET" -eq 1 ) ]]; then
      role_error "--reset-review-round must be used alone or with a review"
    fi
  fi
  [[ -n "$MILESTONE" && ( "$IS_REVIEW" -eq 1 || "$RESET_REVIEW" -eq 1 ) ]] || return 0
  [[ -n "$REVIEW_FILE" ]] || role_error "--milestone requires persistent review storage (CODEX_WORKER_STATE_DIR is disabled)"
  [[ -z "$ROLE_ACTION" ]] || role_error "milestone reviews conflict with role operations"

  local root checksum
  root="$(git -C "$CWD" rev-parse --show-toplevel 2>/dev/null || true)"
  REVIEW_PROJECT="$(normalize_role_path "${root:-$CWD}")"
  (umask 077; mkdir -p -- "$STATE_DIR")
  checksum="$(printf '%s\t%s' "$REVIEW_PROJECT" "$MILESTONE" | cksum)"
  acquire_state_lock "$REVIEW_FILE.${checksum%% *}.lock" "milestone $MILESTONE"
  trap 'cleanup_state_lock; cleanup' EXIT
  read_reviews >/dev/null

  if [[ "$RESET_REVIEW" -eq 1 ]]; then
    if [[ "$IS_REVIEW" -eq 0 ]]; then
      if [[ -n "$COMPLETED_ROUND" ]]; then write_review; fi
      printf 'milestone: %s\nreview_round: reset\n' "$MILESTONE"
      exit 0
    fi
    # A reset coupled to a run replaces the old record only on success.
    COMPLETED_ROUND=""
  fi
  case "$COMPLETED_ROUND" in
    '')
      if [[ "$REVIEW_ROUND" == 2 ]]; then
        echo "error: milestone $MILESTONE must complete Round 1 before Round 2." >&2
        exit 4
      fi
      REVIEW_ROUND=1 ;;
    1)
      if [[ "$REVIEW_ROUND" == 1 ]]; then
        echo "error: milestone $MILESTONE already completed Round 1. Use --review-round 2 or a new milestone." >&2
        exit 4
      fi
      REVIEW_ROUND=2 ;;
    *) review_stop "Milestone $MILESTONE already completed Round 2." ;;
  esac
  review_fingerprint "$root"
}

review_fingerprint() {
  local root="$1" head digest
  # The snapshot describes the target and never resets the counter.
  TARGET_FINGERPRINT=none
  if [[ -n "$root" ]]; then
    head="$(git -C "$root" rev-parse --verify HEAD 2>/dev/null || printf unborn)"
    digest="$(
      {
        git -C "$root" status --porcelain=v2 -z &&
        git -C "$root" diff --no-ext-diff --no-textconv --full-index
      } | git -C "$root" hash-object --stdin
    )"
    TARGET_FINGERPRINT="$head:${digest:0:12}"
  fi
}

guard_review_file() {
  if [[ -n "$REVIEW_FILE" && ( "$FINAL_OUT" == "$REVIEW_FILE" || "$FINAL_LOG" == "$REVIEW_FILE" ||
      "$OUT_FILE" -ef "$REVIEW_FILE" || "$LOG_FILE" -ef "$REVIEW_FILE" ) ]]; then
    role_error "--out and --log must not overwrite reviews.v1.tsv"
  fi
}

clear_review_verdict() {
  SIGN_OFF=UNKNOWN
  ARCHITECTURE=NONE
  REVIEW_VERDICT=UNKNOWN
}

parse_review_verdict() {
  clear_review_verdict
  [[ "$EXIT_CODE" -eq 0 && -s "$RUN_OUT_FILE" ]] || return 0

  local LC_ALL=C line field value fence="" fchar="" flen=0 sign_off_blocked=0 arch_blocked=0
  local fence_open='^[[:space:]]*(`{3,}|~{3,})'
  local marker='^([[:space:]]*(([-*+]|[0-9]+[.)])[[:space:]]+)?)[*_`]*(SIGN-OFF|ARCHITECTURE)[*_`]*:'
  local markup='^(.*[[:space:]:])?(\*\*|__|`)(.+)(\*\*|__|`)([[:space:]:].*)?$'
  local verdict='^(SIGN-OFF|ARCHITECTURE):[[:space:]]*(PASS|BLOCK|FAIL)([[:space:]]+\([^()]*[^()[:space:]][^()]*\))?[[:space:]]*$'
  while IFS= read -r line || [[ -n "$line" ]]; do
    line="${line%$'\r'}"
    if [[ -n "$fence" ]]; then
      if [[ "$line" =~ ^[[:space:]]*(${fchar}{${flen},})[[:space:]]*$ ]]; then
        fence=""
      fi
      continue
    fi
    if [[ "$line" =~ $fence_open ]]; then
      fence="${BASH_REMATCH[1]}"
      fchar="${fence:0:1}"
      flen="${#fence}"
      continue
    fi
    [[ "$line" =~ $marker ]] || continue
    field="${BASH_REMATCH[4]}"
    line="${line:${#BASH_REMATCH[1]}}"
    # Unwrap balanced Markdown at token boundaries, never inside a verdict word.
    while [[ "$line" =~ $markup && "${BASH_REMATCH[2]}" == "${BASH_REMATCH[4]}" ]]; do
      line="${BASH_REMATCH[1]}${BASH_REMATCH[3]}${BASH_REMATCH[5]}"
    done
    # Any valid top-level BLOCK/FAIL sticks and cannot be silently overwritten by a later PASS.
    value=UNKNOWN
    if [[ "$line" =~ $verdict ]]; then
      value="${BASH_REMATCH[2]}"
      if [[ "$value" == FAIL ]]; then value=BLOCK; fi
    fi
    if [[ "$field" == SIGN-OFF ]]; then
      if [[ "$value" == BLOCK ]]; then sign_off_blocked=1; fi
      if [[ "$sign_off_blocked" -eq 1 ]]; then SIGN_OFF=BLOCK; else SIGN_OFF="$value"; fi
    else
      if [[ "$value" == BLOCK ]]; then arch_blocked=1; fi
      if [[ "$arch_blocked" -eq 1 ]]; then ARCHITECTURE=BLOCK; else ARCHITECTURE="$value"; fi
    fi
  done < "$RUN_OUT_FILE"

  if [[ "$SIGN_OFF" == BLOCK || "$ARCHITECTURE" == BLOCK ]]; then
    REVIEW_VERDICT=BLOCK
  elif [[ "$SIGN_OFF" == PASS && ( "$ARCHITECTURE" == PASS || ( -z "$MILESTONE" && "$ARCHITECTURE" == NONE ) ) ]]; then
    REVIEW_VERDICT=PASS
  fi
}

finish_review() {
  [[ "$IS_REVIEW" -eq 1 ]] || return 0
  parse_review_verdict
  [[ "$EXIT_CODE" -eq 0 && -n "$MILESTONE" ]] || return 0
  if [[ ! -s "$RUN_OUT_FILE" ]]; then
    echo "error: missing review report; review round not recorded" >&2
    EXIT_CODE=1
  elif ! write_review; then
    echo "error: failed to update reviews.v1.tsv; review round not recorded" >&2
    EXIT_CODE=1
    clear_review_verdict
  fi
}

review_state_json() {
  if [[ -n "$MILESTONE" ]]; then printf '  "milestone": "%s",\n' "$MILESTONE"; fi
  if [[ -n "$REVIEW_ROUND" ]]; then printf '  "reviewRound": %s,\n' "$REVIEW_ROUND"; fi
  if [[ -n "$REVIEW_VERDICT" ]]; then
    printf '  "signOff": "%s",\n' "$SIGN_OFF"
    printf '  "architecture": "%s",\n' "$ARCHITECTURE"
    printf '  "reviewVerdict": "%s",\n' "$REVIEW_VERDICT"
  fi
}

report_review() {
  [[ -n "$MILESTONE" ]] && printf 'milestone: %s\n' "$MILESTONE"
  [[ -n "$REVIEW_ROUND" ]] && printf 'review_round: %s\n' "$REVIEW_ROUND"
  if [[ -n "$REVIEW_VERDICT" ]]; then
    printf 'sign_off: %s\narchitecture: %s\nreview_verdict: %s\n' "$SIGN_OFF" "$ARCHITECTURE" "$REVIEW_VERDICT"
  fi
}
