#!/usr/bin/env bash
set -euo pipefail

ROOT_DIR="$(CDPATH= cd -P -- "$(dirname -- "$0")/.." && pwd -P)"
WRAPPER="$ROOT_DIR/skills/codex-worker/scripts/run_codex.sh"
SKILL_FILE="$ROOT_DIR/skills/codex-worker/SKILL.md"

TMP_BASE="${TMPDIR:-/tmp}"
TMP_BASE="${TMP_BASE%/}"
[[ -z "$TMP_BASE" ]] && TMP_BASE="/"
TMP_ROOT="$(mktemp -d "${TMP_BASE}/acw-test.XXXXXX")"
TMP_ROOT="$(CDPATH= cd -P -- "$TMP_ROOT" && pwd -P)"
trap 'rm -rf -- "$TMP_ROOT"' EXIT

# Keep all default wrapper temp files contained inside TMP_ROOT so the test leaves no leftovers.
export TMPDIR="$TMP_ROOT"
# Disable state tracking by default so unrelated tests never write to user state directories.
export CODEX_WORKER_STATE_DIR=off
unset CODEX_WORKER_ACTIVE ANTIGRAVITY_CONVERSATION_ID CODEX_WORKER_ROLE CODEX_WORKER_ROLES_FILE CODEX_WORKER_PRESETS_FILE CODEX_WORKER_SANDBOX

FAKE_BIN="$TMP_ROOT/bin"
WORK_REPO="$TMP_ROOT/repo"
CALLER_DIR="$TMP_ROOT/caller"
EXTRA_DIR="$TMP_ROOT/extra"
SYM_PARENT="$TMP_ROOT/real-parent/nested"
mkdir -p -- "$FAKE_BIN" "$WORK_REPO" "$CALLER_DIR" "$EXTRA_DIR" "$SYM_PARENT" "$CALLER_DIR/-"
ln -s "$SYM_PARENT" "$TMP_ROOT/link-nested"

cat >"$FAKE_BIN/codex" <<'EOF'
#!/usr/bin/env bash
set -euo pipefail

OUT_PATH=""
ARGS_LOG="${MOCK_CODEX_ARGS_FILE:?}"
STDIN_LOG="${MOCK_CODEX_STDIN_FILE:-}"
: >"$ARGS_LOG"
printf 'PWD=%s\n' "$(pwd -P)" >>"$ARGS_LOG"

prev=""
READ_STDIN=0
for arg in "$@"; do
  printf 'ARG=%s\n' "$arg" >>"$ARGS_LOG"
  if [[ "$prev" == "-o" ]]; then
    OUT_PATH="$arg"
  fi
  if [[ "$arg" == "-" ]]; then
    READ_STDIN=1
  fi
  prev="$arg"
done

if [[ "$READ_STDIN" -eq 1 && -n "$STDIN_LOG" ]]; then
  cat >"$STDIN_LOG"
fi

echo "[mcp-noise] connecting to noisy server..."
echo "[hook-noise] session hook initialized"
echo "workdir: ${MOCK_CODEX_WORKDIR:-$(pwd -P)}"
echo "session id: 11111111-2222-3333-4444-555555555555"
if [[ "${MOCK_CODEX_PROMPT_TOKENS_NOISE:-0}" == "1" ]]; then
  echo "tokens used"
  echo "the reported count"
fi
echo "tokens used"
echo "12,345"
if [[ -n "${MOCK_CODEX_LOG:-}" ]]; then
  printf '%s\n' "$MOCK_CODEX_LOG" >&2
fi

if [[ -n "${MOCK_CODEX_WRITE_FILE:-}" ]]; then
  printf 'partial edit before interrupt\n' >"$MOCK_CODEX_WRITE_FILE"
fi
if [[ "${MOCK_CODEX_HOT_RELOAD:-0}" == "1" ]]; then
  # The wrapper publishes running just before wait. Keep the child alive until then.
  for _ in {1..100}; do
    if grep -q '"status": "running"' "$CODEX_WORKER_STATE_DIR"/*.json 2>/dev/null; then
      sleep 0.05
      # Overwrite the open inode. A rename would leave Bash reading the old file.
      cat "$TMPDIR/hot-reload.next" >"$TMPDIR/run_codex.sh"
      break
    fi
    sleep 0.05
  done
fi
if [[ -n "${MOCK_CODEX_NESTED_WRAPPER:-}" ]]; then
  nested_status=0
  MOCK_CODEX_NESTED_WRAPPER= bash "$MOCK_CODEX_NESTED_WRAPPER" --prompt "Nested task" || nested_status=$?
  printf 'nested exit: %s\n' "$nested_status"
fi
if [[ -n "${MOCK_CODEX_LATE_FILE:-}" ]]; then
  if [[ "${MOCK_CODEX_LATE_NEW_SESSION:-0}" == "1" ]] && command -v perl >/dev/null 2>&1; then
    perl -MPOSIX=setsid -e 'setsid(); exec @ARGV' sh -c 'sleep 0.6; echo late > "$1"' _ "$MOCK_CODEX_LATE_FILE" &
  else
    (sleep 0.6; echo late >"$MOCK_CODEX_LATE_FILE") &
  fi
fi
if [[ "${MOCK_CODEX_IGNORE_TERM:-0}" == "1" ]]; then
  trap '' TERM
fi
if [[ -n "${MOCK_CODEX_PID_FILE:-}" ]]; then
  printf '%s %s\n' "$$" "$PPID" >"$MOCK_CODEX_PID_FILE"
fi
if [[ "${MOCK_CODEX_SLEEP:-0}" -gt 0 ]]; then
  exec sleep "$MOCK_CODEX_SLEEP"
fi

if [[ "${MOCK_CODEX_FAIL:-0}" == "1" ]]; then
  [[ -n "${MOCK_CODEX_LOG:-}" ]] || echo "fatal: simulated codex failure" >&2
  exit 17
fi

if [[ -n "$OUT_PATH" && "${MOCK_CODEX_SKIP_REPORT:-0}" != 1 ]]; then
  printf 'CLEAN REPORT BODY\n' >"$OUT_PATH"
fi
EOF
chmod +x "$FAKE_BIN/codex"

PASS=0
FAIL=0

assert_contains() {
  local haystack="$1"
  local needle="$2"
  local label="$3"
  if grep -Fq -- "$needle" <<<"$haystack"; then
    PASS=$((PASS + 1))
  else
    echo "FAIL: $label (expected to find: $needle)" >&2
    echo "--- actual output ---" >&2
    echo "$haystack" >&2
    FAIL=$((FAIL + 1))
  fi
}

assert_not_contains() {
  local haystack="$1"
  local needle="$2"
  local label="$3"
  if grep -Fq -- "$needle" <<<"$haystack"; then
    echo "FAIL: $label (did not expect to find: $needle)" >&2
    echo "--- actual output ---" >&2
    echo "$haystack" >&2
    FAIL=$((FAIL + 1))
  else
    PASS=$((PASS + 1))
  fi
}

assert_eq() {
  local actual="$1"
  local expected="$2"
  local label="$3"
  if [[ "$actual" == "$expected" ]]; then
    PASS=$((PASS + 1))
  else
    echo "FAIL: $label (expected '$expected', got '$actual')" >&2
    FAIL=$((FAIL + 1))
  fi
}

assert_line() {
  local haystack="$1"
  local expected_line="$2"
  local label="$3"
  if grep -Fxq -- "$expected_line" <<<"$haystack"; then
    PASS=$((PASS + 1))
  else
    echo "FAIL: $label (expected exact line: $expected_line)" >&2
    echo "--- actual output ---" >&2
    echo "$haystack" >&2
    FAIL=$((FAIL + 1))
  fi
}

assert_not_line() {
  local haystack="$1"
  local forbidden_line="$2"
  local label="$3"
  if grep -Fxq -- "$forbidden_line" <<<"$haystack"; then
    echo "FAIL: $label (did not expect exact line: $forbidden_line)" >&2
    echo "--- actual output ---" >&2
    echo "$haystack" >&2
    FAIL=$((FAIL + 1))
  else
    PASS=$((PASS + 1))
  fi
}

assert_adjacent_args() {
  local file="$1"
  local first="$2"
  local second="$3"
  local label="$4"
  if awk -v a="ARG=$first" -v b="ARG=$second" '
    prev == a && $0 == b { found = 1; exit }
    { prev = $0 }
    END { exit (found ? 0 : 1) }
  ' "$file"; then
    PASS=$((PASS + 1))
  else
    echo "FAIL: $label (expected adjacent args: $first -> $second)" >&2
    cat "$file" >&2
    FAIL=$((FAIL + 1))
  fi
}

echo "Running offline tests for run_codex.sh..."

# 1. exec mode: --color never, noise isolation, session_id/tokens extraction, relative & dash-prefixed paths, CDPATH safety
ARGS_1="$TMP_ROOT/args1.txt"
STDIN_1="$TMP_ROOT/stdin1.txt"
OUT_1="$(
  CDPATH=.
  export CDPATH
  cd "$CALLER_DIR" && \
  PATH="$FAKE_BIN:$PATH" MOCK_CODEX_ARGS_FILE="$ARGS_1" MOCK_CODEX_STDIN_FILE="$STDIN_1" \
  MOCK_CODEX_PROMPT_TOKENS_NOISE=1 \
  bash "$WRAPPER" \
    --mode exec \
    --sandbox read-only \
    --model gpt-6.2-sol \
    --effort high \
    --worktree \
    --cwd "$WORK_REPO" \
    --add-dir "../extra" \
    --out "-out/report.md" \
    --log "-logs/raw.log" \
    --prompt "--help or - Audit this"
)"
ARGS_1_CONTENT="$(cat "$ARGS_1")"
assert_contains "$OUT_1" "status: ok (exit 0)" "exec status ok"
assert_contains "$OUT_1" "session_id: 11111111-2222-3333-4444-555555555555" "exec extracts session_id"
assert_contains "$OUT_1" "tokens_used: 12,345" "exec extracts last valid numeric tokens_used"
assert_contains "$OUT_1" "CLEAN REPORT BODY" "exec prints clean -o report"
assert_not_contains "$OUT_1" "[mcp-noise]" "exec isolates MCP noise out of stdout"
assert_contains "$ARGS_1_CONTENT" "PWD=$WORK_REPO" "exec runs inside --cwd even with CDPATH=."
assert_adjacent_args "$ARGS_1" "--color" "never" "exec passes --color never"
assert_adjacent_args "$ARGS_1" "-m" "gpt-6.2-sol" "exec passes -m gpt-6.2-sol"
assert_adjacent_args "$ARGS_1" "-c" 'model_reasoning_effort="high"' "exec passes quoted effort"
assert_contains "$ARGS_1_CONTENT" "ARG=--worktree" "exec passes --worktree"
assert_adjacent_args "$ARGS_1" "-s" "read-only" "exec passes -s read-only"
assert_adjacent_args "$ARGS_1" "--add-dir" "$EXTRA_DIR" "exec resolves --add-dir relative to caller"
assert_line "$ARGS_1_CONTENT" "ARG=-" "exec passes '-' so dash-prefixed prompts are not parsed as flags"
assert_eq "$(cat "$STDIN_1")" "--help or - Audit this" "dash-prefixed prompt forwarded via stdin"
assert_eq "$(cat "$CALLER_DIR/-out/report.md")" "CLEAN REPORT BODY" "dash-prefixed relative --out resolves cleanly"
assert_contains "$(cat "$CALLER_DIR/-logs/raw.log")" "[mcp-noise]" "dash-prefixed relative --log resolves cleanly"

# 1b. physical --cwd resolution (symlink/.. and directory literally named '-')
ARGS_1B="$TMP_ROOT/args1b.txt"
OUT_1B="$(
  PATH="$FAKE_BIN:$PATH" MOCK_CODEX_ARGS_FILE="$ARGS_1B" \
  bash "$WRAPPER" --cwd "$TMP_ROOT/link-nested/.." --prompt "Physical symlink parent"
)"
assert_contains "$(cat "$ARGS_1B")" "PWD=$TMP_ROOT/real-parent" "--cwd resolves symlink/.. physically"
assert_contains "$OUT_1B" "status: ok (exit 0)" "physical symlink --cwd succeeds"

ARGS_1C="$TMP_ROOT/args1c.txt"
OUT_1C="$(
  cd "$CALLER_DIR" && \
  OLDPWD="$WORK_REPO" PATH="$FAKE_BIN:$PATH" MOCK_CODEX_ARGS_FILE="$ARGS_1C" \
  bash "$WRAPPER" --cwd "-" --prompt "Dash directory check"
)"
assert_contains "$(cat "$ARGS_1C")" "PWD=$CALLER_DIR/-" "--cwd '-' resolves literal directory instead of OLDPWD"
assert_contains "$OUT_1C" "status: ok (exit 0)" "--cwd '-' succeeds"

# 1c. Sandbox defaults must agree with the recorded state, including an omitted resume override.
assert_sandbox() {
  local name="$1" env_value="$2" expected="$3"
  local base="$TMP_ROOT/sandbox-$name"
  shift 3
  PATH="$FAKE_BIN:$PATH" MOCK_CODEX_ARGS_FILE="$base.args" \
    CODEX_WORKER_STATE_DIR="$base" CODEX_WORKER_SANDBOX="$env_value" \
    bash "$WRAPPER" --cwd "$WORK_REPO" --prompt "Check sandbox" "$@" >/dev/null
  if [[ -n "$expected" ]]; then
    assert_adjacent_args "$base.args" -s "$expected" "$name passes -s $expected"
  else
    assert_not_line "$(cat "$base.args")" "ARG=-s" "$name omits -s"
  fi
  assert_contains "$(cat "$base"/*.json)" "\"sandbox\": \"$expected\"" "$name records sandbox in state"
}

assert_sandbox default danger-full-access danger-full-access
assert_sandbox backend danger-full-access danger-full-access --stage backend
assert_sandbox frontend read-only read-only --stage frontend
assert_sandbox trim workspace-write workspace-write --stage trim
assert_sandbox trimmed '  danger-full-access  ' danger-full-access
assert_sandbox blank '   ' workspace-write
assert_sandbox cli-read danger-full-access read-only --sandbox read-only
assert_sandbox cli-write danger-full-access workspace-write --sandbox workspace-write
assert_sandbox plan danger-full-access read-only --stage plan
assert_sandbox review-stage danger-full-access read-only --stage review
assert_sandbox explicit-plan danger-full-access workspace-write --stage plan --sandbox workspace-write
assert_sandbox review-mode danger-full-access read-only --mode review --sandbox danger-full-access
assert_sandbox resume danger-full-access '' --mode resume --session 11111111-2222-3333-4444-555555555555

# 2. resume mode: requires --session, passes -C/-s before subcommand, env defaults, stdin prompt
ARGS_2="$TMP_ROOT/args2.txt"
STDIN_2="$TMP_ROOT/stdin2.txt"
OUT_2="$(
  printf 'Trim bloated tests' | \
  PATH="$FAKE_BIN:$PATH" MOCK_CODEX_ARGS_FILE="$ARGS_2" MOCK_CODEX_STDIN_FILE="$STDIN_2" \
  CODEX_WORKER_MODEL="gpt-6.2-sol" CODEX_WORKER_EFFORT="medium" CODEX_WORKER_SANDBOX=danger-full-access \
  bash "$WRAPPER" --mode resume --session "11111111-2222-3333-4444-555555555555" --cwd "$WORK_REPO" --sandbox read-only
)"
ARGS_2_CONTENT="$(cat "$ARGS_2")"
assert_contains "$OUT_2" "mode: resume" "resume mode header"
assert_adjacent_args "$ARGS_2" "--color" "never" "resume passes --color never"
assert_adjacent_args "$ARGS_2" "-C" "$WORK_REPO" "resume passes -C before subcommand when --cwd set"
assert_adjacent_args "$ARGS_2" "-s" "read-only" "resume passes -s read-only when --sandbox set"
assert_contains "$ARGS_2_CONTENT" "ARG=resume" "resume subcommand"
assert_adjacent_args "$ARGS_2" "11111111-2222-3333-4444-555555555555" "-" "resume passes session id and stdin marker"
assert_adjacent_args "$ARGS_2" "-m" "gpt-6.2-sol" "env CODEX_WORKER_MODEL applies"
assert_adjacent_args "$ARGS_2" "-c" 'model_reasoning_effort="medium"' "env CODEX_WORKER_EFFORT applies"
assert_eq "$(cat "$STDIN_2")" "Trim bloated tests" "stdin prompt forwarded in resume"

# 2b. resume without --session is rejected (prevents silent new-thread fallback)
set +e
ERR_NO_SESS="$(PATH="$FAKE_BIN:$PATH" bash "$WRAPPER" --mode resume --cwd "$WORK_REPO" --prompt "Continue" 2>&1)"
RC_NO_SESS=$?
set -e
assert_eq "$RC_NO_SESS" "2" "resume without --session fails fast with exit 2"
assert_contains "$ERR_NO_SESS" "--session <id> is required" "resume missing-session error is clear"

RC_INVALID_SESS=0
ERR_INVALID_SESS="$(PATH="$FAKE_BIN:$PATH" bash "$WRAPPER" --mode resume --session "abc-123" --prompt "Continue" 2>&1)" || RC_INVALID_SESS=$?
assert_eq "$RC_INVALID_SESS" "2" "resume rejects a non-UUID --session"
assert_contains "$ERR_INVALID_SESS" "expected an 8-4-4-4-12 hex UUID" "resume invalid-session error is clear"

# 3. resume mode without --cwd omits -C and reports actual workdir from Codex log
ARGS_2B="$TMP_ROOT/args2b.txt"
OUT_2B="$(
  PATH="$FAKE_BIN:$PATH" MOCK_CODEX_ARGS_FILE="$ARGS_2B" MOCK_CODEX_WORKDIR="/original/session/repo" \
  bash "$WRAPPER" --mode resume --session "ABCDEF01-2222-3333-4444-555555555555" --prompt "Check status"
)"
assert_not_contains "$(cat "$ARGS_2B")" "ARG=-C" "resume without --cwd does not force -C"
assert_contains "$OUT_2B" "cwd: /original/session/repo" "resume reports workdir from Codex output"

# 4. review mode (scoped): omits prompt, enforces -s read-only, overrides review_model
ARGS_3="$TMP_ROOT/args3.txt"
OUT_3="$(
  PATH="$FAKE_BIN:$PATH" MOCK_CODEX_ARGS_FILE="$ARGS_3" CODEX_WORKER_SANDBOX=danger-full-access \
  bash "$WRAPPER" \
    --mode review \
    --model gpt-6.2-sol \
    --effort xhigh \
    --cwd "$WORK_REPO" \
    --review-flag --base main </dev/null
)"
ARGS_3_CONTENT="$(cat "$ARGS_3")"
assert_contains "$OUT_3" "mode: review" "scoped review mode header"
assert_adjacent_args "$ARGS_3" "--color" "never" "review passes --color never"
assert_adjacent_args "$ARGS_3" "-s" "read-only" "review enforces -s read-only before subcommand"
assert_contains "$ARGS_3_CONTENT" "ARG=review" "review subcommand"
assert_adjacent_args "$ARGS_3" "-c" 'review_model="gpt-6.2-sol"' "review overrides review_model when --model is set"
assert_adjacent_args "$ARGS_3" "--base" "main" "review passes --base main"
assert_not_line "$ARGS_3_CONTENT" "ARG=--uncommitted" "review omits --uncommitted when --base is set"
assert_not_line "$ARGS_3_CONTENT" "ARG=-" "scoped review does not pass prompt arg"

# 5. review mode (custom prompt only, no --review-flag): passes '-' and omits --uncommitted
ARGS_3B="$TMP_ROOT/args3b.txt"
STDIN_3B="$TMP_ROOT/stdin3b.txt"
OUT_3B="$(
  PATH="$FAKE_BIN:$PATH" MOCK_CODEX_ARGS_FILE="$ARGS_3B" MOCK_CODEX_STDIN_FILE="$STDIN_3B" \
  bash "$WRAPPER" \
    --mode review \
    --model gpt-6.2-sol \
    --effort xhigh \
    --cwd "$WORK_REPO" \
    --prompt "Audit contract drift"
)"
ARGS_3B_CONTENT="$(cat "$ARGS_3B")"
assert_contains "$OUT_3B" "status: ok (exit 0)" "custom prompt review succeeds"
assert_not_line "$ARGS_3B_CONTENT" "ARG=--uncommitted" "custom prompt review omits --uncommitted"
assert_line "$ARGS_3B_CONTENT" "ARG=-" "custom prompt review reads prompt from stdin"
assert_eq "$(cat "$STDIN_3B")" "Audit contract drift" "custom review prompt forwarded"

# 6. review mode rejects combining --review-flag with --prompt
set +e
ERR_CONFLICT="$(
  PATH="$FAKE_BIN:$PATH" bash "$WRAPPER" \
    --mode review --cwd "$WORK_REPO" --review-flag --uncommitted --prompt "Audit" 2>&1
)"
RC_CONFLICT=$?
set -e
assert_eq "$RC_CONFLICT" "2" "review rejects combining --review-flag and --prompt"
assert_contains "$ERR_CONFLICT" "does not allow combining --review-flag" "review conflict prints actionable message"

# 7. failed run preserves existing --out; --out/--log collisions via direct path, symlink, hardlink, and directory are rejected
STALE_OUT="$TMP_ROOT/stale.md"
printf 'STALE PRIOR REPORT\n' >"$STALE_OUT"
ARGS_4="$TMP_ROOT/args4.txt"
set +e
OUT_4="$(
  PATH="$FAKE_BIN:$PATH" MOCK_CODEX_ARGS_FILE="$ARGS_4" MOCK_CODEX_FAIL=1 \
  bash "$WRAPPER" --cwd "$WORK_REPO" --out "$STALE_OUT" --prompt "Trigger error" 2>&1
)"
RC_4=$?
set -e
assert_eq "$RC_4" "17" "propagates codex non-zero exit code"
assert_contains "$OUT_4" "status: failed (exit 17)" "prints failed status"
assert_not_contains "$OUT_4" "STALE PRIOR REPORT" "failed run never prints stale --out content"
assert_contains "$OUT_4" "simulated codex failure" "prints error log tail on failure"
assert_eq "$(cat "$STALE_OUT")" "STALE PRIOR REPORT" "failed run does not corrupt pre-existing --out"

ln -s "$STALE_OUT" "$TMP_ROOT/sym-log.log"
ln "$STALE_OUT" "$TMP_ROOT/hard-log.log"
ln -s "$TMP_ROOT/dangling-target.md" "$TMP_ROOT/dangling-log.log"

set +e
ERR_SAME="$(PATH="$FAKE_BIN:$PATH" bash "$WRAPPER" --cwd "$WORK_REPO" --out "$TMP_ROOT/same.txt" --log "$TMP_ROOT/same.txt" --prompt "hi" 2>&1)"
RC_SAME=$?
ERR_SYM="$(PATH="$FAKE_BIN:$PATH" bash "$WRAPPER" --cwd "$WORK_REPO" --out "$STALE_OUT" --log "$TMP_ROOT/sym-log.log" --prompt "hi" 2>&1)"
RC_SYM=$?
ERR_HARD="$(PATH="$FAKE_BIN:$PATH" bash "$WRAPPER" --cwd "$WORK_REPO" --out "$STALE_OUT" --log "$TMP_ROOT/hard-log.log" --prompt "hi" 2>&1)"
RC_HARD=$?
ERR_DANG="$(PATH="$FAKE_BIN:$PATH" bash "$WRAPPER" --cwd "$WORK_REPO" --out "$TMP_ROOT/dangling-target.md" --log "$TMP_ROOT/dangling-log.log" --prompt "hi" 2>&1)"
RC_DANG=$?
ERR_DIR="$(PATH="$FAKE_BIN:$PATH" bash "$WRAPPER" --cwd "$WORK_REPO" --out "$WORK_REPO" --prompt "hi" 2>&1)"
RC_DIR=$?
set -e
assert_eq "$RC_SAME" "2" "rejects identical --out and --log"
assert_eq "$RC_SYM" "2" "rejects symlink --log pointing to --out"
assert_eq "$RC_HARD" "2" "rejects hardlink --log sharing inode with --out"
assert_eq "$RC_DANG" "2" "rejects dangling symlink --log pointing to --out"
assert_eq "$RC_DIR" "2" "rejects directory path passed to --out"
assert_eq "$(cat "$STALE_OUT")" "STALE PRIOR REPORT" "collision checks do not truncate existing --out"

# 8. relative TMPDIR resolves cleanly when --cwd differs
ARGS_TMP="$TMP_ROOT/args_tmp.txt"
OUT_TMP="$(
  cd "$CALLER_DIR" && \
  TMPDIR="." PATH="$FAKE_BIN:$PATH" MOCK_CODEX_ARGS_FILE="$ARGS_TMP" \
  bash "$WRAPPER" --cwd "$WORK_REPO" --prompt "Relative tmpdir check"
)"
assert_contains "$OUT_TMP" "CLEAN REPORT BODY" "relative TMPDIR still captures -o report across --cwd"

# 9. Both signals cancel descendants before reporting. A TERM-ignoring child requires KILL.
assert_interruption() {
  local label="$1" signal="$2" expected_rc="$3" ignore_term="$4"
  local worktree="$TMP_ROOT/sig-$label" pid_file="$TMP_ROOT/$label.pid"
  local report="$TMP_ROOT/$label.stdout" late_file="" wrapper_pid child_pid parent_pid watchdog_pid
  local rc=0 timed_out=0 child_alive=0
  mkdir -p -- "$worktree"
  git -C "$worktree" init -q
  [[ "$ignore_term" == "1" ]] || late_file="$worktree/late.txt"

  # Job control gives the asynchronous wrapper a normal SIGINT disposition.
  set -m
  PATH="$FAKE_BIN:$PATH" MOCK_CODEX_ARGS_FILE="$TMP_ROOT/$label.args" MOCK_CODEX_PID_FILE="$pid_file" \
    MOCK_CODEX_WORKDIR="$worktree" MOCK_CODEX_WRITE_FILE="$worktree/todo.txt" MOCK_CODEX_SLEEP=30 \
    MOCK_CODEX_IGNORE_TERM="$ignore_term" MOCK_CODEX_LATE_FILE="$late_file" CODEX_WORKER_TERM_GRACE_MS=200 \
    bash "$WRAPPER" --cwd "$WORK_REPO" --prompt "Long task" >"$report" 2>&1 &
  wrapper_pid=$!
  set +m
  for _ in {1..40}; do
    [[ -s "$pid_file" ]] && break
    sleep 0.05
  done
  if ! read -r child_pid parent_pid 2>/dev/null <"$pid_file"; then
    kill -KILL "$wrapper_pid" 2>/dev/null || true
    wait "$wrapper_pid" 2>/dev/null || true
    echo "FAIL: $label: mock Codex did not start" >&2
    cat "$report" >&2
    FAIL=$((FAIL + 1))
    return
  fi

  assert_eq "$parent_pid" "$wrapper_pid" "$label: Codex is the direct child of the wrapper"
  if command -v setsid >/dev/null 2>&1 || command -v perl >/dev/null 2>&1 || command -v python3 >/dev/null 2>&1; then
    local isolated=0
    kill -0 -- "-$child_pid" 2>/dev/null && isolated=1
    assert_eq "$isolated" "1" "$label: Codex PID matches its process group ID"
  fi

  kill -"$signal" "$wrapper_pid"
  sleep 1.8 &
  watchdog_pid=$!
  while kill -0 "$wrapper_pid" 2>/dev/null && kill -0 "$watchdog_pid" 2>/dev/null; do
    sleep 0.05
  done
  if kill -0 "$wrapper_pid" 2>/dev/null; then
    timed_out=1
    kill -KILL "$wrapper_pid" 2>/dev/null || true
  fi
  kill -TERM "$watchdog_pid" 2>/dev/null || true
  wait "$watchdog_pid" 2>/dev/null || true
  wait "$wrapper_pid" 2>/dev/null || rc=$?
  if kill -0 "$child_pid" 2>/dev/null; then
    child_alive=1
    kill -KILL "$child_pid" 2>/dev/null || true
  fi

  assert_eq "$timed_out" "0" "$label: wrapper exits within 1.8 seconds of cancellation"
  assert_eq "$child_alive" "0" "$label: Codex PID is gone when wrapper exits"
  assert_eq "$rc" "$expected_rc" "$label: wrapper propagates the interruption exit code"
  local output
  output="$(cat "$report")"
  assert_contains "$output" "status: interrupted (SIG$signal) (exit $expected_rc)" "$label: interrupted status"
  assert_contains "$output" "cwd: $worktree" "$label: reports the actual worktree path"
  assert_contains "$output" "session_id: 11111111-2222-3333-4444-555555555555" "$label: emits session_id for resume"
  assert_contains "$output" "log_file:" "$label: reports the log file path"
  assert_contains "$output" "--- WORKTREE CHANGES ---" "$label: reports worktree changes"
  assert_contains "$output" "?? todo.txt" "$label: lists the partial edit"
  if [[ -n "$late_file" ]]; then
    sleep 0.85
    assert_eq "$([[ -e "$late_file" ]] && echo present || echo absent)" "absent" "$label: descendant never writes late.txt"
    assert_not_contains "$output" "?? late.txt" "$label: snapshot has no late write"
  fi
}

assert_interruption term-descendant TERM 143 0
MOCK_CODEX_LATE_NEW_SESSION=1 assert_interruption term-setsid-descendant TERM 143 0
assert_interruption int-descendant INT 130 0
assert_interruption stubborn TERM 143 1

# 9b. A child that invokes the wrapper again is rejected by the inherited guard.
NESTED_LOG="$TMP_ROOT/nested.log"
NESTED_OUTPUT="$(
  PATH="$FAKE_BIN:$PATH" MOCK_CODEX_ARGS_FILE="$TMP_ROOT/nested.args" MOCK_CODEX_NESTED_WRAPPER="$WRAPPER" \
  CODEX_WORKER_ACTIVE=0 bash "$WRAPPER" --cwd "$WORK_REPO" --log "$NESTED_LOG" --prompt "Outer task"
)"
assert_contains "$NESTED_OUTPUT" "status: ok (exit 0)" "outer worker succeeds"
assert_contains "$(cat "$NESTED_LOG")" "nested exit: 2" "nested worker exits 2"
assert_contains "$(cat "$NESTED_LOG")" "nested run_codex.sh invocation is not allowed" "nested worker error is clear"

# 10. argument validation: invalid --effort, --sandbox, --worktree in review, duplicate --review-flag
set +e
ERR_EFFORT="$(PATH="$FAKE_BIN:$PATH" bash "$WRAPPER" --cwd "$WORK_REPO" --effort turbo --prompt "hi" 2>&1)"
RC_EFFORT=$?
ERR_SANDBOX="$(PATH="$FAKE_BIN:$PATH" bash "$WRAPPER" --cwd "$WORK_REPO" --sandbox bogus --prompt "hi" 2>&1)"
RC_SANDBOX=$?
ERR_ENV_SANDBOX="$(PATH="$FAKE_BIN:$PATH" CODEX_WORKER_SANDBOX=bogus bash "$WRAPPER" --cwd "$WORK_REPO" --prompt "hi" 2>&1)"
RC_ENV_SANDBOX=$?
ERR_WT="$(PATH="$FAKE_BIN:$PATH" bash "$WRAPPER" --mode review --worktree --cwd "$WORK_REPO" </dev/null 2>&1)"
RC_WT=$?
ERR_DUP="$(PATH="$FAKE_BIN:$PATH" bash "$WRAPPER" --mode review --review-flag --base main --review-flag --uncommitted --cwd "$WORK_REPO" </dev/null 2>&1)"
RC_DUP=$?
ERR_BADBASE="$(PATH="$FAKE_BIN:$PATH" bash "$WRAPPER" --mode review --review-flag --base -h --cwd "$WORK_REPO" </dev/null 2>&1)"
RC_BADBASE=$?
set -e
assert_eq "$RC_EFFORT" "2" "rejects invalid --effort with exit 2"
assert_contains "$ERR_EFFORT" "unsupported --effort" "prints effort error message"
assert_eq "$RC_SANDBOX" "2" "rejects invalid --sandbox with exit 2"
assert_contains "$ERR_SANDBOX" "unsupported --sandbox" "prints sandbox error message"
assert_eq "$RC_ENV_SANDBOX" "2" "rejects invalid CODEX_WORKER_SANDBOX with exit 2"
assert_contains "$ERR_ENV_SANDBOX" "CODEX_WORKER_SANDBOX" "identifies invalid sandbox environment variable"
assert_eq "$RC_WT" "2" "rejects --worktree outside exec mode"
assert_eq "$RC_DUP" "2" "rejects duplicate --review-flag"
assert_eq "$RC_BADBASE" "2" "rejects flag-like value for --base"

# 11. State tracking & --label tests
assert_failed_run_reason() {
  local name="$1" log="$2" expected="$3" output rc=0
  local dir="$TMP_ROOT/state-$name"
  output="$(
    PATH="$FAKE_BIN:$PATH" MOCK_CODEX_ARGS_FILE="$TMP_ROOT/$name.args" MOCK_CODEX_FAIL=1 \
    MOCK_CODEX_LOG="$log" CODEX_WORKER_STATE_DIR="$dir" \
    bash "$WRAPPER" --cwd "$WORK_REPO" --prompt "Check failure reason" 2>&1
  )" || rc=$?
  assert_eq "$rc" "17" "$name preserves the exit code"
  assert_contains "$(cat "$dir"/*.json)" "\"failureReason\": \"$expected\"" "$name state reason"
  if [[ "$expected" == quota ]]; then
    assert_line "$output" "failure_reason: quota" "$name reports quota"
    assert_line "$output" "fallback_hint: Codex quota/rate limit reached — do not retry blindly; switch to solo (--set-role solo, or --set-role solo --scope project --cwd <repo> if a project override exists) or use a fresh zero-context read-only subagent, then optionally invoke Codex via --role standard once quota resets." "$name gives fallback guidance"
  else
    assert_not_contains "$output" "failure_reason:" "$name has no failure reason"
    assert_not_contains "$output" "fallback_hint:" "$name has no fallback hint"
  fi
}
assert_failed_run_reason usage 'ERROR: {"error":{"type":"usage_limit_reached"}}' quota
assert_failed_run_reason rate 'ERROR: unexpected status 429 Too Many Requests' quota
assert_failed_run_reason exceeded 'ERROR: Rate limit exceeded. Please retry later.' quota
assert_failed_run_reason status 'ERROR: request failed with status 429' quota
assert_failed_run_reason prompt $'user\nHTTP 429 usage_limit_reached\nERROR: 401 Unauthorized' ''
assert_failed_run_reason fixture $'exec\ncat fixture.json\n succeeded in 1ms:\n{"error":{"code":"insufficient_quota"}}\nconnection lost' ''
assert_failed_run_reason mcp $'ERROR: MCP server demo: HTTP 429\nERROR: 401 Unauthorized' ''
assert_failed_run_reason recovered $'ERROR: HTTP 429\nthinking\nRetry succeeded\nconnection lost' ''
assert_failed_run_reason last $'ERROR: HTTP 429\nFatal: connection lost' ''
assert_failed_run_reason detail $'exec\npwd\nERROR: request failed\n{"error":{"code":"insufficient_quota"}}' quota
assert_failed_run_reason ordinary $'+ HTTP 429\n+ERROR: unexpected status 429 Too Many Requests\n- usage_limit_reached\nconst msg = "Rate limit reached";\nassert.equal(status, 429)' ''

assert_local_failure() {
  local name="$1" message="$2" output rc=0
  local dir="$TMP_ROOT/state-$name"
  shift 2
  output="$(
    PATH="$FAKE_BIN:$PATH" MOCK_CODEX_ARGS_FILE="$TMP_ROOT/$name.args" MOCK_CODEX_SKIP_REPORT=1 \
    MOCK_CODEX_LOG="ERROR: HTTP 429" CODEX_WORKER_STATE_DIR="$dir" \
    bash "$WRAPPER" --cwd "$WORK_REPO" --prompt "Check local failure" "$@" 2>&1
  )" || rc=$?
  assert_eq "$rc" "1" "$name fails after a successful child"
  assert_contains "$output" "$message" "$name reaches local finalization"
  assert_contains "$output" "ERROR: HTTP 429" "$name log ends with a quota diagnostic"
  assert_contains "$(cat "$dir"/*.json)" '"failureReason": ""' "$name state has no quota reason"
  assert_not_contains "$output" "failure_reason:" "$name has no failure reason"
  assert_not_contains "$output" "fallback_hint:" "$name has no fallback hint"
}
assert_local_failure delivery 'failed to deliver report' --out "$TMP_ROOT/missing.md"
assert_local_failure review 'missing review report' --mode review --milestone missing

STATE_TEST_DIR="$TMP_ROOT/state-runs"
STATE_OK_OUT="$(
  PATH="$FAKE_BIN:$PATH" MOCK_CODEX_ARGS_FILE="$TMP_ROOT/state-ok.args" \
  CODEX_WORKER_STATE_DIR="$STATE_TEST_DIR" MOCK_CODEX_LOG="ERROR: HTTP 429" \
  bash "$WRAPPER" --cwd "$WORK_REPO" --model gpt-6.2-sol --effort high \
    --task "Release Audit" \
    --label $'Review "quoted" \\ path\nsecond line' --prompt "Inspect core parser"
)"
assert_contains "$STATE_OK_OUT" "status: ok (exit 0)" "state-tracked run succeeds"
assert_not_contains "$STATE_OK_OUT" "fallback_hint:" "successful retry has no fallback hint"
STATE_FILES=("$STATE_TEST_DIR"/*.json)
assert_contains "$(cat "${STATE_FILES[0]}")" '"failureReason": ""' "success clears quota reason"
assert_eq "${#STATE_FILES[@]}" "1" "writes one state json file"
if [[ -f "${STATE_FILES[0]}" ]]; then
  PASS=$((PASS + 1))
else
  echo "FAIL: expected real state json file, got ${STATE_FILES[0]}" >&2
  FAIL=$((FAIL + 1))
fi
if command -v node >/dev/null 2>&1; then
  STATE_CHECK="$(node -e '
    const fs = require("fs");
    const d = JSON.parse(fs.readFileSync(process.argv[1], "utf8"));
    console.log([d.status, d.exitCode, d.mode, d.model, d.effort, d.label, d.task, d.promptPreview, d.sessionId, d.tokensUsed].join("|"));
  ' "${STATE_FILES[0]}")"
  assert_contains "$STATE_CHECK" "ok|0|exec|gpt-6.2-sol|high|Review \"quoted\" \\ path second line|Release Audit|Inspect core parser|11111111-2222-3333-4444-555555555555|1234" "state json parses cleanly with escaped label, task, and numeric tokens"
fi

# Interrupted run updates state file to interrupted
STATE_INT_DIR="$TMP_ROOT/state-int"
STATE_INT_PID_FILE="$TMP_ROOT/state-int.pid"
PATH="$FAKE_BIN:$PATH" MOCK_CODEX_ARGS_FILE="$TMP_ROOT/state-int.args" \
  MOCK_CODEX_PID_FILE="$STATE_INT_PID_FILE" MOCK_CODEX_SLEEP=10 MOCK_CODEX_LOG="ERROR: HTTP 429" \
  CODEX_WORKER_STATE_DIR="$STATE_INT_DIR" CODEX_WORKER_ROLES_FILE="$TMP_ROOT/interrupt.tsv" \
  bash "$WRAPPER" --cwd "$WORK_REPO" --label "Long review" --prompt "Wait" >"$TMP_ROOT/state-int.out" 2>&1 &
STATE_INT_WRAPPER_PID=$!
for _ in $(seq 1 40); do
  [[ -s "$STATE_INT_PID_FILE" ]] && break
  sleep 0.05
done
CODEX_WORKER_STATE_DIR="$STATE_INT_DIR" CODEX_WORKER_ROLES_FILE="$TMP_ROOT/interrupt.tsv" \
  bash "$WRAPPER" --set-role swapped >/dev/null
kill -TERM "$STATE_INT_WRAPPER_PID" 2>/dev/null || true
set +e
wait "$STATE_INT_WRAPPER_PID"
STATE_INT_RC=$?
set -e
assert_eq "$STATE_INT_RC" "143" "interrupted state-tracked run exits 143"
assert_line "$(cat "$TMP_ROOT/state-int.out")" "role: standard (default)" "mid-run switch leaves the report unchanged"
STATE_INT_FILES=("$STATE_INT_DIR"/*.json)
assert_eq "${#STATE_INT_FILES[@]}" "1" "interrupted run leaves one state file"
assert_contains "$(cat "${STATE_INT_FILES[0]}")" '"failureReason": ""' "interruption clears quota reason"
assert_not_contains "$(cat "$TMP_ROOT/state-int.out")" "fallback_hint:" "interruption has no fallback hint"
assert_contains "$(cat "${STATE_INT_FILES[0]}")" '"role": "standard"' "mid-run switch leaves interrupted state frozen"
if [[ -f "${STATE_INT_FILES[0]}" ]]; then
  PASS=$((PASS + 1))
else
  echo "FAIL: expected real interrupted state json file, got ${STATE_INT_FILES[0]}" >&2
  FAIL=$((FAIL + 1))
fi
if command -v node >/dev/null 2>&1; then
  STATE_INT_STATUS="$(node -e 'const fs=require("fs"); const d=JSON.parse(fs.readFileSync(process.argv[1],"utf8")); console.log(d.status+"|"+d.exitCode);' "${STATE_INT_FILES[0]}")"
  assert_eq "$STATE_INT_STATUS" "interrupted|143" "interrupted state json records interrupted and 143"
fi

# Reusing --out on a failed run must not expose prior run's report in state json
REUSED_OUT="$TMP_ROOT/shared-report.md"
STATE_REUSE_DIR="$TMP_ROOT/state-reuse"
PATH="$FAKE_BIN:$PATH" MOCK_CODEX_ARGS_FILE="$TMP_ROOT/reuse-ok.args" \
  CODEX_WORKER_STATE_DIR="$STATE_REUSE_DIR" \
  bash "$WRAPPER" --cwd "$WORK_REPO" --out "$REUSED_OUT" --prompt "First ok run" >/dev/null
set +e
PATH="$FAKE_BIN:$PATH" MOCK_CODEX_ARGS_FILE="$TMP_ROOT/reuse-fail.args" MOCK_CODEX_FAIL=1 \
  CODEX_WORKER_STATE_DIR="$STATE_REUSE_DIR" \
  bash "$WRAPPER" --cwd "$WORK_REPO" --out "$REUSED_OUT" --prompt "Second failed run" >/dev/null 2>&1
REUSE_FAIL_RC=$?
set -e
assert_eq "$REUSE_FAIL_RC" "17" "second failed run exits 17"
if command -v node >/dev/null 2>&1; then
  REUSE_CHECK="$(node -e '
    const fs = require("fs"), path = require("path");
    const files = fs.readdirSync(process.argv[1]).filter((f) => f.endsWith(".json")).map((f) => JSON.parse(fs.readFileSync(path.join(process.argv[1], f), "utf8")));
    const failed = files.find((d) => d.status === "failed");
    console.log(failed ? `${failed.status}|${failed.outFile}` : "missing");
  ' "$STATE_REUSE_DIR")"
  assert_eq "$REUSE_CHECK" "failed|" "failed run with reused --out clears outFile in state json"
fi

# Review mode records read-only sandbox (not default workspace-write)
STATE_REVIEW_DIR="$TMP_ROOT/state-review"
PATH="$FAKE_BIN:$PATH" MOCK_CODEX_ARGS_FILE="$TMP_ROOT/state-review.args" \
  CODEX_WORKER_STATE_DIR="$STATE_REVIEW_DIR" \
  bash "$WRAPPER" --mode review --cwd "$WORK_REPO" --review-flag --uncommitted </dev/null >/dev/null
if command -v node >/dev/null 2>&1; then
  REVIEW_SANDBOX="$(node -e '
    const fs = require("fs"), path = require("path");
    const f = fs.readdirSync(process.argv[1]).find((x) => x.endsWith(".json"));
    console.log(JSON.parse(fs.readFileSync(path.join(process.argv[1], f), "utf8")).sandbox);
  ' "$STATE_REVIEW_DIR")"
  assert_eq "$REVIEW_SANDBOX" "read-only" "review mode writes read-only sandbox to state json"
fi

# Leading-zero tokens must still produce valid JSON
STATE_ZERO_DIR="$TMP_ROOT/state-zero"
ZERO_BIN="$TMP_ROOT/zero-bin"
mkdir -p -- "$ZERO_BIN"
cat >"$ZERO_BIN/codex" <<'EOF'
#!/usr/bin/env bash
echo "workdir: $(pwd -P)"
echo "tokens used"
echo "0007"
EOF
chmod +x "$ZERO_BIN/codex"
PATH="$ZERO_BIN:$PATH" CODEX_WORKER_STATE_DIR="$STATE_ZERO_DIR" \
  bash "$WRAPPER" --cwd "$WORK_REPO" --prompt "Zero padded tokens" >/dev/null
if command -v node >/dev/null 2>&1; then
  ZERO_TOK="$(node -e '
    const fs = require("fs"), path = require("path");
    const f = fs.readdirSync(process.argv[1]).find((x) => x.endsWith(".json"));
    console.log(JSON.parse(fs.readFileSync(path.join(process.argv[1], f), "utf8")).tokensUsed);
  ' "$STATE_ZERO_DIR")"
  assert_eq "$ZERO_TOK" "7" "leading-zero tokens normalize to valid JSON integer"
fi

# Unwritable state dir must never break wrapper execution
BLOCKER_FILE="$TMP_ROOT/not-a-dir"
: >"$BLOCKER_FILE"
UNWRITABLE_OUT="$(
  PATH="$FAKE_BIN:$PATH" MOCK_CODEX_ARGS_FILE="$TMP_ROOT/state-unwritable.args" \
  CODEX_WORKER_STATE_DIR="$BLOCKER_FILE/sub" \
  bash "$WRAPPER" --cwd "$WORK_REPO" --prompt "Still works"
)"
assert_contains "$UNWRITABLE_OUT" "status: ok (exit 0)" "unwritable state dir does not fail run"

# 11b. An in-place plugin update during wait must not change the rest of this run.
HOT_WRAPPER="$TMP_ROOT/run_codex.sh"
HOT_STATE="$TMP_ROOT/hot-reload-runs"
cp "${WRAPPER%/*}/"*.sh "$TMP_ROOT/"
{
  for _ in {1..70}; do echo '# hot reload padding shifts the script offsets'; done
  cat "$WRAPPER"
} >"$TMP_ROOT/hot-reload.next"
HOT_RC=0
PATH="$FAKE_BIN:$PATH" MOCK_CODEX_ARGS_FILE="$TMP_ROOT/hot-reload.args" MOCK_CODEX_HOT_RELOAD=1 \
  CODEX_WORKER_STATE_DIR="$HOT_STATE" bash "$HOT_WRAPPER" --cwd "$WORK_REPO" --prompt "Hot reload" \
  >"$TMP_ROOT/hot-reload.stdout" 2>"$TMP_ROOT/hot-reload.stderr" || HOT_RC=$?
assert_eq "$(cmp -s "$HOT_WRAPPER" "$TMP_ROOT/hot-reload.next" && echo updated)" "updated" "mock rewrote the running wrapper"
assert_eq "$HOT_RC" "0" "hot reload preserves exit code"
assert_eq "$(cat "$TMP_ROOT/hot-reload.stderr")" "" "hot reload emits no stderr or command not found errors"
assert_eq "$(tail -n 2 "$TMP_ROOT/hot-reload.stdout")" $'--- FINAL REPORT ---\nCLEAN REPORT BODY' "hot reload preserves the full report"
HOT_JSON="$(cat "$HOT_STATE"/*.json)"
assert_contains "$HOT_JSON" '"status": "ok"' "hot reload finalizes state"
assert_contains "$HOT_JSON" '"exitCode": 0' "hot reload records exit code"
if command -v node >/dev/null 2>&1; then
  HOT_CHECK="$(node -e '
    const state = JSON.parse(require("fs").readFileSync(0, "utf8"));
    console.log(state.childPid === null && Number.isFinite(Date.parse(state.finishedAt)));
  ' <<<"$HOT_JSON")"
  assert_eq "$HOT_CHECK" "true" "hot reload writes valid terminal JSON with a finish time and no child"
fi

# 12. Stage & presets.json resolution tests
PRESETS_TEST_DIR="$TMP_ROOT/presets-root"
PRESETS_STATE_DIR="$PRESETS_TEST_DIR/runs"
PRESETS_FILE="$PRESETS_TEST_DIR/presets.json"
PRESET_PROJ="$TMP_ROOT/preset-app"
PRESET_SUB="$PRESET_PROJ/packages/api"
PRESET_SIBLING="$TMP_ROOT/preset-app-2"
mkdir -p -- "$PRESETS_TEST_DIR" "$PRESET_SUB" "$PRESET_SIBLING"

cat >"$PRESETS_FILE" <<EOF
{
  "version": 1,
  "global": {
    "plan": { "model": "", "effort": "xhigh" },
    "frontend": { "model": "frontend-model", "effort": "medium" },
    "backend": { "model": "gpt-6.2-sol", "effort": "high" },
    "review": { "model": "gpt-6.2-sol", "effort": "xhigh" },
    "trim": { "model": "gpt-6.2-sol", "effort": "medium" },
    "imagegen": { "model": "", "effort": "" }
  },
  "projects": {
    "$PRESET_PROJ": {
      "label": "preset-app",
      "stages": {
        "plan": { "model": "", "effort": "" },
        "backend": { "model": "", "effort": "" },
        "review": { "model": "gpt-6.2-astra", "effort": "" },
        "trim": { "model": "", "effort": "" },
        "imagegen": { "model": "", "effort": "" }
      }
    }
  }
}
EOF

# Invalid --stage exits 2
set +e
ERR_STAGE="$(PATH="$FAKE_BIN:$PATH" bash "$WRAPPER" --cwd "$WORK_REPO" --stage bogus --prompt "hi" 2>&1)"
RC_STAGE=$?
set -e
assert_eq "$RC_STAGE" "2" "rejects invalid --stage with exit 2"
assert_contains "$ERR_STAGE" "unsupported --stage" "prints stage error message"

# Global preset applies when --model/--effort omitted and reports preset source
PRESET_GLOBAL_OUT="$(
  PATH="$FAKE_BIN:$PATH" MOCK_CODEX_ARGS_FILE="$TMP_ROOT/preset-global.args" \
  CODEX_WORKER_STATE_DIR="$PRESETS_STATE_DIR" CODEX_WORKER_MODEL= CODEX_WORKER_EFFORT= \
  bash "$WRAPPER" --cwd "$PRESET_SIBLING" --stage backend --prompt "Use global backend preset"
)"
assert_contains "$PRESET_GLOBAL_OUT" "preset: global:backend (model=gpt-6.2-sol, effort=high)" "prints active preset source when preset applies"
assert_contains "$(cat "$TMP_ROOT/preset-global.args")" "ARG=gpt-6.2-sol" "global preset applies model to non-matching sibling dir"
assert_contains "$(cat "$TMP_ROOT/preset-global.args")" 'ARG=model_reasoning_effort="high"' "global preset applies effort"

# Effort-only global preset (empty model) must NOT shift effort into -m
PATH="$FAKE_BIN:$PATH" MOCK_CODEX_ARGS_FILE="$TMP_ROOT/preset-effort-only.args" \
  CODEX_WORKER_STATE_DIR="$PRESETS_STATE_DIR" CODEX_WORKER_MODEL= CODEX_WORKER_EFFORT= \
  bash "$WRAPPER" --cwd "$PRESET_SIBLING" --stage plan --prompt "Plan with effort only" >/dev/null
if grep -Fq -- "ARG=-m" "$TMP_ROOT/preset-effort-only.args"; then
  echo "FAIL: effort-only preset must not pass -m" >&2
  FAIL=$((FAIL + 1))
else
  PASS=$((PASS + 1))
fi
assert_contains "$(cat "$TMP_ROOT/preset-effort-only.args")" 'ARG=model_reasoning_effort="xhigh"' "effort-only preset applies effort cleanly without IFS shift"

# Project preset overrides model in subdirectory while inheriting global effort; mode review auto-selects stage=review
PRESET_MIXED_OUT="$(
  PATH="$FAKE_BIN:$PATH" MOCK_CODEX_ARGS_FILE="$TMP_ROOT/preset-proj-review.args" \
  CODEX_WORKER_STATE_DIR="$PRESETS_STATE_DIR" CODEX_WORKER_MODEL= CODEX_WORKER_EFFORT= \
  bash "$WRAPPER" --mode review --cwd "$PRESET_SUB" --review-flag --uncommitted </dev/null
)"
assert_contains "$PRESET_MIXED_OUT" "preset: model=gpt-6.2-astra [project:$PRESET_PROJ:review], effort=xhigh [global:review]" "mixed project+global preset attributes each field to its actual source"
assert_contains "$(cat "$TMP_ROOT/preset-proj-review.args")" "ARG=gpt-6.2-astra" "project preset overrides model in nested subdirectory"
assert_contains "$(cat "$TMP_ROOT/preset-proj-review.args")" 'ARG=review_model="gpt-6.2-astra"' "project preset also overrides review_model"
assert_contains "$(cat "$TMP_ROOT/preset-proj-review.args")" 'ARG=model_reasoning_effort="xhigh"' "project preset inherits global effort when blank"

# Single-field CLI --model override on mixed preset must attribute only the actually-used global effort
PRESET_PARTIAL_OUT="$(
  PATH="$FAKE_BIN:$PATH" MOCK_CODEX_ARGS_FILE="$TMP_ROOT/preset-partial.args" \
  CODEX_WORKER_STATE_DIR="$PRESETS_STATE_DIR" CODEX_WORKER_MODEL= CODEX_WORKER_EFFORT= \
  bash "$WRAPPER" --cwd "$PRESET_SUB" --stage review --model cli-only-model --prompt "Partial override"
)"
assert_contains "$PRESET_PARTIAL_OUT" "preset: global:review (effort=xhigh)" "partial CLI --model override reports only the adopted global effort source"

# Explicit CLI --model/--effort always override project and global presets (and must not claim preset applied)
PRESET_OVERRIDE_OUT="$(
  PATH="$FAKE_BIN:$PATH" MOCK_CODEX_ARGS_FILE="$TMP_ROOT/preset-cli-override.args" \
  CODEX_WORKER_STATE_DIR="$PRESETS_STATE_DIR" CODEX_WORKER_MODEL= CODEX_WORKER_EFFORT= \
  bash "$WRAPPER" --cwd "$PRESET_SUB" --stage review --model custom-override --effort low --prompt "Explicit override"
)"
if grep -Fq -- "preset:" <<<"$PRESET_OVERRIDE_OUT"; then
  echo "FAIL: explicit CLI override must not report preset line" >&2
  FAIL=$((FAIL + 1))
else
  PASS=$((PASS + 1))
fi
assert_contains "$(cat "$TMP_ROOT/preset-cli-override.args")" "ARG=custom-override" "explicit --model beats project preset"
assert_contains "$(cat "$TMP_ROOT/preset-cli-override.args")" 'ARG=model_reasoning_effort="low"' "explicit --effort beats global preset"

# Resume without explicit --cwd must NOT pick project preset from caller directory (uses global trim preset)
(
  cd "$PRESET_SUB"
  PATH="$FAKE_BIN:$PATH" MOCK_CODEX_ARGS_FILE="$TMP_ROOT/preset-resume-nocwd.args" \
    CODEX_WORKER_STATE_DIR="$PRESETS_STATE_DIR" CODEX_WORKER_MODEL= CODEX_WORKER_EFFORT= \
    bash "$WRAPPER" --mode resume --session 11111111-2222-3333-4444-555555555555 --stage review --prompt "Resume without cwd" >/dev/null
)
assert_contains "$(cat "$TMP_ROOT/preset-resume-nocwd.args")" "ARG=gpt-6.2-sol" "resume without --cwd uses global preset instead of caller project override"

# Case-insensitive CODEX_WORKER_PRESETS_FILE=Off disables preset loading
PATH="$FAKE_BIN:$PATH" MOCK_CODEX_ARGS_FILE="$TMP_ROOT/preset-off-case.args" \
  CODEX_WORKER_STATE_DIR="$PRESETS_STATE_DIR" CODEX_WORKER_PRESETS_FILE="Off" \
  CODEX_WORKER_MODEL= CODEX_WORKER_EFFORT= \
  bash "$WRAPPER" --cwd "$PRESET_SUB" --stage review --prompt "Presets off" >/dev/null
if grep -Fq -- "ARG=-m" "$TMP_ROOT/preset-off-case.args"; then
  echo "FAIL: CODEX_WORKER_PRESETS_FILE=Off must disable presets" >&2
  FAIL=$((FAIL + 1))
else
  PASS=$((PASS + 1))
fi

# 13. Agent Skills spec guard: SKILL.md frontmatter description must be <= 1024 UTF-8 bytes
DESC_LEN="$(awk '
  /^---$/ { fm++; next }
  fm == 1 && /^description:/ { in_desc = 1; next }
  fm == 1 && in_desc && /^[[:space:]]/ {
    if (!indent) indent = match($0, /[^[:space:]]/) - 1
    if (desc != "") desc = desc " "
    desc = desc substr($0, indent + 1)
    next
  }
  fm == 1 && in_desc { in_desc = 0 }
  END { printf "%s", desc }
' "$SKILL_FILE" | wc -c)"
if [[ "$DESC_LEN" -gt 0 && "$DESC_LEN" -le 1024 ]]; then
  PASS=$((PASS + 1))
else
  echo "FAIL: SKILL.md description length ($DESC_LEN) must be between 1 and 1024 UTF-8 bytes" >&2
  FAIL=$((FAIL + 1))
fi

# 14. Role commands must work before prompt capture, with only Bash and filesystem/Git tools.
ROLE_BIN="$TMP_ROOT/role-bin"
ROLE_REPO="$TMP_ROOT/role 项目"
ROLE_WT="$TMP_ROOT/role-wt"
ROLE_FILE="$TMP_ROOT/config/roles.tsv"
mkdir -p "$ROLE_BIN" "$ROLE_REPO/src"
for tool in git basename dirname mkdir mktemp mv rm rmdir sleep stat date; do
  ln -s "$(command -v "$tool")" "$ROLE_BIN/$tool"
done
git -C "$ROLE_REPO" init -q
git -C "$ROLE_REPO" -c user.name=Test -c user.email=test@example.invalid commit -q --allow-empty --no-gpg-sign -m base
git -C "$ROLE_REPO" worktree add -q --detach "$ROLE_WT"
mkdir "$ROLE_WT/src"

role_cli() {
  # Role operations ignore invalid run-only settings.
  PATH="$ROLE_BIN" CODEX_WORKER_STATE_DIR="$TMP_ROOT/roles/runs" CODEX_WORKER_ROLES_FILE="$ROLE_FILE" \
    CODEX_WORKER_SANDBOX=bogus /bin/bash "$WRAPPER" "$@"
}

assert_eq "$(TMPDIR="$TMP_ROOT/missing" role_cli --get-role)" \
  $'profile: standard\nsource: default\nprojectPath: \nrevision: 0' "empty role store does not require a prompt temp dir"
assert_eq "$(role_cli --set-role supervisor)" \
  $'profile: supervisor\nsource: global\nprojectPath: \nrevision: 1' "set global without codex or JSON tools"
assert_eq "$(role_cli --swap-role --scope project --cwd "$ROLE_REPO")" \
  "$(printf 'profile: codex-lead\nsource: project:%s\nprojectPath: %s\nrevision: 2' "$ROLE_REPO" "$ROLE_REPO")" \
  "project swap inherits global"
for dir in "$ROLE_REPO/src" "$ROLE_WT/src"; do
  assert_line "$(role_cli --get-role --cwd "$dir")" "source: project:$ROLE_REPO" "match role in $dir"
done
assert_line "$(CODEX_WORKER_ROLE=standard role_cli --get-role --cwd "$ROLE_REPO")" "source: env" "env beats project"
assert_eq "$(role_cli --clear-role --cwd "$ROLE_REPO")" \
  $'profile: supervisor\nsource: global\nprojectPath: \nrevision: 3' "clear falls back to global"
assert_line "$(role_cli --swap-role)" "profile: codex-lead" "global swap"
assert_line "$(role_cli --set-role swapped --scope project --cwd "$ROLE_REPO")" "profile: swapped" "set project"
BEFORE_ROLE="$(cat "$ROLE_FILE")"
assert_line "$(CODEX_WORKER_ROLES_FILE="$ROLE_FILE" /bin/bash "$WRAPPER" --get-role)" "revision: 0" "disabled state wins over role path"
DISABLED_RC=0
DISABLED_OUT="$(CODEX_WORKER_STATE_DIR="$TMP_ROOT/disabled/runs" CODEX_WORKER_ROLES_FILE=Off \
  /bin/bash "$WRAPPER" --swap-role 2>&1)" || DISABLED_RC=$?
assert_eq "$DISABLED_RC" "2" "disabled role writes fail"
assert_contains "$DISABLED_OUT" "disabled" "disabled storage error"
assert_eq "$([[ -e "$TMP_ROOT/disabled" ]] && echo created || echo absent)" absent "disabled storage creates nothing"

# Role paths use the physical prefix even for a missing child of a symlink.
ALIAS_DIR="$TMP_ROOT/alias"
REAL_DIR="$TMP_ROOT/real‍项目"
mkdir "$REAL_DIR"
ln -s "$REAL_DIR" "$ALIAS_DIR"
ALIAS_FILE="$TMP_ROOT/alias.tsv"
alias_role() {
  PATH="$ROLE_BIN" CODEX_WORKER_STATE_DIR=" $TMP_ROOT/runs/. " CODEX_WORKER_ROLES_FILE=" $ALIAS_FILE " \
    /bin/bash "$WRAPPER" "$@"
}
printf 'version\t1\nrevision\t5\nglobal\tstandard\nproject\t%s\tswapped\nproject\t%s\tsupervisor\n' \
  "$REAL_DIR" "$ALIAS_DIR" > "$ALIAS_FILE"
assert_line "$(alias_role --get-role --cwd "$REAL_DIR")" "profile: supervisor" "last alias row wins"
assert_line "$(alias_role --swap-role --scope project --cwd "$ALIAS_DIR")" "source: project:$REAL_DIR" "canonical swap"
assert_eq "$(grep '^project' "$ALIAS_FILE")" "$(printf 'project\t%s\tcodex-lead' "$REAL_DIR")" "swap removes duplicates"
assert_line "$(alias_role --clear-role --cwd "$REAL_DIR")" "profile: standard" "physical clear removes alias"
alias_role --set-role supervisor --scope project --cwd "$REAL_DIR/missing/./child" >/dev/null
assert_line "$(alias_role --get-role --cwd "$ALIAS_DIR/missing/child")" "source: project:$REAL_DIR/missing/child" "match missing suffix"
alias_role --clear-role --cwd "$ALIAS_DIR/missing/child" >/dev/null
assert_not_contains "$(cat "$ALIAS_FILE")" "project" "clear through symlink"
assert_line "$(CODEX_WORKER_ROLE=$' \tswapped\n' alias_role --get-role)" "profile: swapped" "trim env profile"
assert_line "$(CODEX_WORKER_ROLE='   ' alias_role --get-role)" "source: global" "empty override is unset"
bad_rc=0
CODEX_WORKER_ROLE=' invalid ' alias_role --swap-role >/dev/null 2>&1 || bad_rc=$?
assert_eq "$bad_rc" 2 "invalid environment blocks CLI mutation"
assert_line "$(alias_role --get-role)" "revision: 9" "invalid override never changes revision"
bad_rc=0
CODEX_WORKER_STATE_DIR="$TMP_ROOT/"$'bad\177dir' /bin/bash "$WRAPPER" --get-role >/dev/null 2>&1 || bad_rc=$?
assert_eq "$bad_rc" 2 "reject internal control byte in state directory"
assert_line "$(CODEX_WORKER_STATE_DIR=' off ' CODEX_WORKER_ROLES_FILE="$ALIAS_FILE" /bin/bash "$WRAPPER" --get-role)" \
  "source: default" "trim disabled state"
assert_line "$(CODEX_WORKER_STATE_DIR="$TMP_ROOT/unused" CODEX_WORKER_ROLES_FILE=' none ' /bin/bash "$WRAPPER" --get-role)" \
  "source: default" "trim disabled roles"
(cd "$ALIAS_DIR" && CODEX_WORKER_STATE_DIR=' ./runs/. ' /bin/bash "$WRAPPER" --set-role swapped >/dev/null)
assert_contains "$(cat "$REAL_DIR/roles.v1.tsv")" $'global\tswapped' "state sibling uses normalized parent"
for byte in '\001' '\037' '\177' '\000'; do
  printf 'version\t1\nrevision\t1\nglobal\tstandard\nproject\t/bad%bkey\tswapped\n' "$byte" > "$ALIAS_FILE"
  bad_rc=0
  alias_role --swap-role >/dev/null 2>&1 || bad_rc=$?
  assert_eq "$bad_rc" 2 "reject control byte $byte on disk"
done
printf 'version\t1\nrevision\t9\nglobal\tstandard\n' > "$ALIAS_FILE"
mkdir "$ALIAS_FILE.lock"
touch -t 200001010000 "$ALIAS_FILE.lock/pid-99999999" "$ALIAS_FILE.lock"
assert_line "$(alias_role --swap-role)" "revision: 10" "Bash recovers a dead lock"
assert_eq "$(echo "$ALIAS_FILE.lock"*)" "$ALIAS_FILE.lock*" "no lock or staging directory left"

# 15. The override is frozen in state and never changes the role file.
ROLE_RUNS="$TMP_ROOT/role-runs"
ROLE_OUT="$(PATH="$FAKE_BIN:$PATH" MOCK_CODEX_ARGS_FILE="$TMP_ROOT/frontend.args" \
  CODEX_WORKER_STATE_DIR="$ROLE_RUNS" CODEX_WORKER_ROLES_FILE="$ROLE_FILE" CODEX_WORKER_ROLE=standard \
  CODEX_WORKER_PRESETS_FILE="$PRESETS_FILE" bash "$WRAPPER" --cwd "$ROLE_REPO" --role supervisor \
    --stage frontend --prompt "Frontend")"
assert_line "$ROLE_OUT" "role: supervisor (cli)" "CLI beats env and project"
assert_adjacent_args "$TMP_ROOT/frontend.args" -m frontend-model "frontend preset reaches mock Codex"
assert_contains "$(cat "$ROLE_RUNS"/*.json)" '"role": "supervisor"' "run role frozen"
assert_contains "$(cat "$ROLE_RUNS"/*.json)" '"roleSource": "cli"' "run role source frozen"
assert_eq "$(cat "$ROLE_FILE")" "$BEFORE_ROLE" "per-run role never persists"
role_cli --set-role standard >/dev/null
role_cli --set-role codex-lead --scope project --cwd "$ROLE_REPO" >/dev/null
ROLE_SESSION=11111111-2222-3333-4444-555555555555
printf '{"sessionId":"%s","role":"swapped"}\n' "$ROLE_SESSION" > "$ROLE_RUNS/older.json"
touch -t 200001010000 "$ROLE_RUNS/older.json"
printf '{"sessionId":"%s","role":"unknown"}\n' "$ROLE_SESSION" > "$ROLE_RUNS/invalid.json"
printf '{"sessionId":"%s","role":""}\n' "$ROLE_SESSION" > "$ROLE_RUNS/empty.json"
printf '{"sessionId":"unrelated","role":"swapped"}\n' > "$ROLE_RUNS/unrelated.json"
resume_role() (
  cd "$ROLE_REPO/src"
  PATH="$FAKE_BIN:$PATH" MOCK_CODEX_ARGS_FILE="$TMP_ROOT/resume-role.args" \
    CODEX_WORKER_STATE_DIR=" $ROLE_RUNS/. " CODEX_WORKER_ROLES_FILE="$ROLE_FILE" \
    /bin/bash "$WRAPPER" --mode resume --session "$1" --prompt "Resume" "${@:2}"
)
assert_line "$(resume_role "$ROLE_SESSION" --cwd "$ROLE_REPO")" "role: supervisor (session:$ROLE_SESSION)" "resume with cwd restores frozen role"
assert_line "$(CODEX_WORKER_ROLE=swapped resume_role "$ROLE_SESSION")" "role: supervisor (session:$ROLE_SESSION)" "resume without cwd preserves role over env"
assert_contains "$(cat "$ROLE_RUNS"/*.json)" "\"roleSource\": \"session:$ROLE_SESSION\"" "resume records session provenance"
assert_line "$(resume_role "$ROLE_SESSION" --role swapped)" "role: swapped (cli)" "explicit CLI overrides frozen role"
printf '{"role":"codex-lead","sessionId":"%s"}\n' "$ROLE_SESSION" > "$ROLE_RUNS/newest.json"
touch -t 203701010000 "$ROLE_RUNS/newest.json"
assert_line "$(resume_role "$ROLE_SESSION")" "role: codex-lead (session:$ROLE_SESSION)" "newest matching compact state wins"
assert_line "$(resume_role aaaaaaaa-2222-3333-4444-555555555555)" "role: standard (global)" "unknown resume does not infer caller project"
assert_line "$(resume_role aaaaaaaa-2222-3333-4444-555555555555 --cwd "$ROLE_REPO")" "role: codex-lead (project:$ROLE_REPO)" "unknown resume with cwd falls back to project"
assert_line "$(CODEX_WORKER_ROLE=swapped PATH="$FAKE_BIN:$PATH" MOCK_CODEX_ARGS_FILE="$TMP_ROOT/off.args" \
  CODEX_WORKER_STATE_DIR=' off ' /bin/bash "$WRAPPER" --mode resume --session "$ROLE_SESSION" --prompt Resume)" \
  "role: swapped (env)" "disabled state falls back to env"

# 16. Solo is a live launch policy even when a resume has a frozen role.
SOLO_DIR="$TMP_ROOT/solo"
SOLO_ARGS="$SOLO_DIR/mock.args"
SOLO_PROJECT="$SOLO_DIR/项目 \"A\""
mkdir -p "$SOLO_PROJECT/src"
solo_cli() {
  PATH="$FAKE_BIN:$PATH" MOCK_CODEX_ARGS_FILE="$SOLO_ARGS" CODEX_WORKER_STATE_DIR="$SOLO_DIR/runs" \
    /bin/bash "$WRAPPER" "$@"
}
assert_solo_blocked() {
  local output rc=0
  : > "$SOLO_ARGS"
  output="$(solo_cli "$@" --prompt Solo 2>&1)" || rc=$?
  assert_eq "$rc" 2 "$* blocked"
  assert_contains "$output" "solo" "$* identifies solo mode"
  assert_contains "$output" "--role standard" "$* explains single-run exception"
  assert_eq "$(cat "$SOLO_ARGS")" "" "$* never launches Codex"
}

assert_solo_blocked --role solo
CODEX_WORKER_ROLE=' solo ' assert_solo_blocked --cwd "$WORK_REPO"
assert_line "$(solo_cli --set-role solo)" "profile: solo" "global solo"
assert_eq "$(solo_cli --get-role)" $'profile: solo\nsource: global\nprojectPath: \nrevision: 1' "get-role remains four lines"
assert_contains "$(solo_cli --help)" "--get-design-director" "help under solo"
assert_solo_blocked --mode exec
assert_line "$(solo_cli --swap-role --scope project --cwd "$SOLO_PROJECT")" "profile: standard" "swap inherited solo"
assert_line "$(solo_cli --get-role --cwd "$SOLO_PROJECT/src")" "source: project:$SOLO_PROJECT" "swap writes project override"
assert_line "$(solo_cli --clear-role --cwd "$SOLO_PROJECT")" "profile: solo" "clear inherits solo again"
assert_line "$(solo_cli --swap-role)" "profile: standard" "global solo swap"
solo_cli --set-role solo --scope project --cwd "$SOLO_PROJECT" >/dev/null
assert_solo_blocked --cwd "$SOLO_PROJECT/src"
cp "$SOLO_DIR/roles.v1.tsv" "$SOLO_DIR/before.tsv"
assert_line "$(solo_cli --cwd "$SOLO_PROJECT/src" --role supervisor --prompt Once)" \
  "role: supervisor (cli)" "one-shot project exception"
SOLO_RESUME=(--mode resume --session "$ROLE_SESSION")
assert_solo_blocked "${SOLO_RESUME[@]}"
assert_solo_blocked "${SOLO_RESUME[@]}" --cwd "$SOLO_PROJECT"
NO_CLI_RC=0
NO_CLI_OUT="$(PATH="$ROLE_BIN" CODEX_WORKER_STATE_DIR="$SOLO_DIR/runs" \
  /bin/bash "$WRAPPER" "${SOLO_RESUME[@]}" --prompt Resume 2>&1)" || NO_CLI_RC=$?
assert_eq "$NO_CLI_RC" 2 "resume checks saved project before looking for Codex, without JSON tools"
assert_contains "$NO_CLI_OUT" "--role standard" "escaped project path matches without JSON tools"
assert_line "$(MOCK_CODEX_WORKDIR="$SOLO_PROJECT/src" solo_cli "${SOLO_RESUME[@]}" --role standard --prompt Once)" \
  "role: standard (cli)" "explicit resume exception"
assert_solo_blocked "${SOLO_RESUME[@]}"
cmp "$SOLO_DIR/before.tsv" "$SOLO_DIR/roles.v1.tsv"
CODEX_WORKER_ROLE=solo assert_solo_blocked "${SOLO_RESUME[@]}" --cwd "$WORK_REPO"
assert_line "$(CODEX_WORKER_ROLE=solo solo_cli --role swapped --prompt Once)" "role: swapped (cli)" "explicit role beats env solo"
assert_line "$(CODEX_WORKER_ROLE=standard solo_cli --cwd "$SOLO_PROJECT" --prompt Env)" "role: standard (env)" "env overrides disk solo"
assert_solo_blocked "${SOLO_RESUME[@]}"
assert_line "$(solo_cli "${SOLO_RESUME[@]}" --cwd "$WORK_REPO" --prompt Elsewhere)" "role: standard (session:$ROLE_SESSION)" "explicit cwd selects live policy"
cmp "$SOLO_DIR/before.tsv" "$SOLO_DIR/roles.v1.tsv"

LEGACY_SESSION=aaaaaaab-2222-3333-4444-555555555555
printf '{"sessionId":"%s","cwd":"%s","role":"supervisor"}\n' "$LEGACY_SESSION" "$WORK_REPO" > "$SOLO_DIR/runs/legacy.json"
assert_line "$(cd "$SOLO_PROJECT" && solo_cli --mode resume --session "$LEGACY_SESSION" --prompt Resume)" \
  "role: supervisor (session:$LEGACY_SESSION)" "solo caller never replaces a saved non-solo project"
printf '{"sessionId":"%s","role":"solo"}\n' "$LEGACY_SESSION" > "$SOLO_DIR/runs/legacy.json"
assert_solo_blocked --mode resume --session "$LEGACY_SESSION"
CLEARED_SESSION=aaaaaaac-2222-3333-4444-555555555555
CLEARED_RC=0
CLEARED_OUT="$(solo_cli --mode resume --session "$CLEARED_SESSION" --prompt Resume 2>&1)" || CLEARED_RC=$?
assert_eq "$CLEARED_RC" 2 "implicit resume with cleared history is blocked when project solo rules exist"
assert_contains "$CLEARED_OUT" "session cwd is unknown" "cleared-history resume block mentions unknown session cwd"
assert_line "$(solo_cli --mode resume --session "$CLEARED_SESSION" --cwd "$WORK_REPO" --prompt Resume)" \
  "role: standard (global)" "explicit non-solo cwd allows resuming cleared session"
assert_line "$(solo_cli --mode resume --session "$CLEARED_SESSION" --role standard --prompt Resume)" \
  "role: standard (cli)" "explicit non-solo role allows resuming cleared session"

# 17. Reading the design director has no runtime or storage side effects.
PREF_FILE="$SOLO_DIR/ui-prefs.json"
DEFAULT_DIRECTOR=$'designDirector: auto\nsource: default'
: > "$SOLO_ARGS"
assert_eq "$(solo_cli --get-design-director)" "$DEFAULT_DIRECTOR" "missing prefs"
for raw in '{' '{"locale":"zh"}' '{"designDirector":"unknown"}' '{"designDirector":"codex\n"}'; do
  printf '%s\n' "$raw" > "$PREF_FILE"
  assert_eq "$(solo_cli --get-design-director)" "$DEFAULT_DIRECTOR" "invalid or legacy prefs: $raw"
done
for director in auto codex antigravity subagent; do
  printf '{"locale":"zh","designDirector":"%s"}\n' "$director" > "$PREF_FILE"
  assert_eq "$(CODEX_WORKER_ROLE=solo solo_cli --get-design-director)" \
    "designDirector: $director"$'\nsource: prefs' "explicit $director preference"
done
for parser in none node python3 jq; do
  expected="$DEFAULT_DIRECTOR"
  if [[ "$parser" != none ]]; then
    command -v "$parser" >/dev/null || continue
    ln -s "$(command -v "$parser")" "$ROLE_BIN/$parser"
    expected=$'designDirector: subagent\nsource: prefs'
  fi
  assert_eq "$(PATH="$ROLE_BIN" CODEX_WORKER_STATE_DIR="$SOLO_DIR/runs" /bin/bash "$WRAPPER" --get-design-director)" \
    "$expected" "read preference using $parser"
  if [[ "$parser" != none ]]; then rm "$ROLE_BIN/$parser"; fi
done
assert_eq "$(CODEX_WORKER_STATE_DIR=off /bin/bash "$WRAPPER" --get-design-director)" "$DEFAULT_DIRECTOR" "disabled prefs"
assert_eq "$(cat "$SOLO_ARGS")" "" "reading preferences never launches Codex"

echo "Passed: $PASS, Failed: $FAIL"
if [[ $FAIL -ne 0 ]]; then
  exit 1
fi
