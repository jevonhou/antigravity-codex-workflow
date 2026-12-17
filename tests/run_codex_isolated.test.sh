#!/usr/bin/env bash
set -euo pipefail

ROOT_DIR="$(CDPATH= cd -P -- "$(dirname -- "$0")/.." && pwd -P)"
WRAPPER="$ROOT_DIR/skills/codex-worker/scripts/run_codex.sh"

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
#!/bin/bash
set -eu
printf 'PWD=%s\n' "$(pwd -P)" >"$MOCK_CODEX_ARGS_FILE"
printf 'ARG=%s\n' "$@" >>"$MOCK_CODEX_ARGS_FILE"
while [[ $# -gt 0 ]]; do
  if [[ "$1" == -o ]]; then printf 'Done\n' >"$2"; fi
  shift
done
if [[ -n "${MOCK_CODEX_WORKDIR-$(pwd -P)}" ]]; then
  echo "workdir: ${MOCK_CODEX_WORKDIR-$(pwd -P)}"
fi
echo "session id: 11111111-2222-3333-4444-555555555555"
EOF
chmod +x "$FAKE_BIN/codex"
unset MOCK_CODEX_WORKDIR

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

assert_invalid_isolation() {
  local expected="$1" output rc=0
  shift
  output="$(PATH="$FAKE_BIN:$PATH" /bin/bash "$WRAPPER" --isolated-dir "$@" </dev/null 2>&1)" || rc=$?
  assert_eq "$rc" 2 "rejects --isolated-dir $*"
  assert_contains "$output" "$expected" "explains invalid isolation"
}
assert_invalid_isolation "missing value for --isolated-dir"
assert_invalid_isolation "--mode exec" "$EXTRA_DIR" --mode resume
assert_invalid_isolation "--mode exec" "$EXTRA_DIR" --mode review
assert_invalid_isolation "--worktree" "$EXTRA_DIR" --worktree
assert_invalid_isolation "role operations" "$EXTRA_DIR" --get-role
assert_invalid_isolation "standalone --reset-review-round" "$EXTRA_DIR" --reset-review-round --milestone demo
assert_invalid_isolation "directory does not exist" "$TMP_ROOT/missing"
assert_invalid_isolation "control character in --isolated-dir" "$EXTRA_DIR"$'\n'
mkdir "$EXTRA_DIR"$'\n'
ln -s "$EXTRA_DIR"$'\n' "$TMP_ROOT/control-link"
assert_invalid_isolation "control character in --isolated-dir" "$TMP_ROOT/control-link"


PRESETS_FILE="$TMP_ROOT/presets.json"
PRESET_PROJ="$TMP_ROOT/preset-app"
PRESET_SUB="$PRESET_PROJ/packages/api"
mkdir -p "$PRESET_SUB"
cat >"$PRESETS_FILE" <<EOF
{
  "version": 1,
  "projects": {
    "$PRESET_PROJ": {
      "stages": { "review": { "model": "gpt-6.2-astra", "effort": "" } }
    }
  }
}
EOF
# A review stage in exec mode still uses the project for presets and milestone tracking.
ISOLATED_RUNS="$TMP_ROOT/isolated/runs"
ISOLATED_ARGS="$TMP_ROOT/isolated.args"
ISOLATED_OUT="$(
  cd "$CALLER_DIR"
  PATH="$FAKE_BIN:$PATH" MOCK_CODEX_ARGS_FILE="$ISOLATED_ARGS" MOCK_CODEX_WORKDIR="" \
    CODEX_WORKER_STATE_DIR="$ISOLATED_RUNS" CODEX_WORKER_PRESETS_FILE="$PRESETS_FILE" \
    /bin/bash "$WRAPPER" --cwd "$PRESET_SUB" --isolated-dir ../link-nested --stage review \
      --milestone demo --reset-review-round --prompt "Isolated review"
)"
assert_line "$(cat "$ISOLATED_ARGS")" "PWD=$SYM_PARENT" "launches inside physical isolated directory"
assert_adjacent_args "$ISOLATED_ARGS" -C "$SYM_PARENT" "passes physical isolated directory to Codex"
assert_adjacent_args "$ISOLATED_ARGS" -m gpt-6.2-astra "isolated exec uses project preset"
assert_contains "$(cat "$ISOLATED_RUNS/reviews.v1.tsv")" "$PRESET_SUB"$'\tdemo\t' "review belongs to project"
assert_eq "$(grep -A1 '^cwd:' <<<"$ISOLATED_OUT")" "cwd: $SYM_PARENT"$'\n'"project_cwd: $PRESET_SUB" \
  "report distinguishes both paths without a log workdir"
ISOLATED_JSON="$(cat "$ISOLATED_RUNS"/*.json)"
assert_contains "$ISOLATED_JSON" "\"cwd\": \"$SYM_PARENT\"" "state records execution directory"
assert_contains "$ISOLATED_JSON" "\"projectPath\": \"$PRESET_SUB\"" "state preserves project identity"


ROLE_SESSION=11111111-2222-3333-4444-555555555555
ROLE_BIN="$TMP_ROOT/role-bin"
mkdir "$ROLE_BIN"
for tool in git basename dirname mkdir mktemp mv rm rmdir sleep stat date; do
  ln -s "$(command -v "$tool")" "$ROLE_BIN/$tool"
done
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
  assert_contains "$output" "solo mode blocks Codex" "$* matches solo policy rather than unknown session cwd"
  assert_contains "$output" "--role standard" "$* explains single-run exception"
  assert_eq "$(cat "$SOLO_ARGS")" "" "$* never launches Codex"
}

solo_cli --set-role solo --scope project --cwd "$SOLO_PROJECT" >/dev/null
assert_solo_blocked --cwd "$SOLO_PROJECT/src"
assert_solo_blocked --cwd "$SOLO_PROJECT/src" --isolated-dir "$EXTRA_DIR"
cp "$SOLO_DIR/roles.v1.tsv" "$SOLO_DIR/before.tsv"
assert_line "$(solo_cli --cwd "$SOLO_PROJECT/src" --isolated-dir "$EXTRA_DIR" --role supervisor --prompt Once)" \
  "role: supervisor (cli)" "one-shot project exception"
SOLO_RESUME=(--mode resume --session "$ROLE_SESSION")
assert_solo_blocked "${SOLO_RESUME[@]}"
assert_solo_blocked "${SOLO_RESUME[@]}" --cwd "$SOLO_PROJECT"
NO_CLI_RC=0
NO_CLI_OUT="$(PATH="$ROLE_BIN" CODEX_WORKER_STATE_DIR="$SOLO_DIR/runs" \
  /bin/bash "$WRAPPER" "${SOLO_RESUME[@]}" --prompt Resume 2>&1)" || NO_CLI_RC=$?
assert_eq "$NO_CLI_RC" 2 "resume checks saved project before looking for Codex, without JSON tools"
assert_contains "$NO_CLI_OUT" "solo mode blocks Codex" "escaped project path matches without JSON tools"
assert_contains "$NO_CLI_OUT" "--role standard" "blocked resume explains the single-run exception"
assert_line "$(MOCK_CODEX_WORKDIR="$EXTRA_DIR" solo_cli "${SOLO_RESUME[@]}" --role standard --prompt Once)" \
  "role: standard (cli)" "explicit resume exception"
assert_solo_blocked "${SOLO_RESUME[@]}"
cmp "$SOLO_DIR/before.tsv" "$SOLO_DIR/roles.v1.tsv"

LEGACY_SESSION=aaaaaaab-2222-3333-4444-555555555555
printf '{"sessionId":"%s","projectPath":"","cwd":"%s","role":"solo"}\n' "$LEGACY_SESSION" "$WORK_REPO" > "$SOLO_DIR/runs/legacy.json"
assert_solo_blocked --mode resume --session "$LEGACY_SESSION"

# Each scenario uses its own history for the mock's fixed session ID.
SOLO_DIR="$TMP_ROOT/ordinary"
SOLO_ARGS="$SOLO_DIR/mock.args"
mkdir "$SOLO_DIR"
OUT_1="$(solo_cli --cwd "$WORK_REPO" --prompt Ordinary)"
assert_not_contains "$OUT_1" "project_cwd:" "ordinary exec keeps the original report format"
assert_contains "$(cat "$SOLO_DIR"/runs/*.json)" '"projectPath": ""' "ordinary exec has no project override"

SOLO_DIR="$TMP_ROOT/worktree"
SOLO_ARGS="$SOLO_DIR/mock.args"
WT="$TMP_ROOT/wt"
mkdir "$SOLO_DIR" "$WT"
WT_OUT="$(MOCK_CODEX_WORKDIR="$WT" solo_cli --cwd "$WORK_REPO" --worktree --prompt Worktree)"
assert_not_contains "$WT_OUT" "project_cwd:" "worktree keeps the original report format"
assert_line "$(cat "$SOLO_ARGS")" "ARG=--worktree" "requests managed worktree"
WT_JSON="$(cat "$SOLO_DIR"/runs/*.json)"
assert_contains "$WT_JSON" '"projectPath": ""' "worktree has no project override"
assert_contains "$WT_JSON" "\"cwd\": \"$WT\"" "worktree uses log workdir"
solo_cli --set-role solo --scope project --cwd "$WT" >/dev/null
assert_solo_blocked "${SOLO_RESUME[@]}"

MOCK_CODEX_WORKDIR="" solo_cli "${SOLO_RESUME[@]}" --role standard --prompt Resume >/dev/null
WT_RESUME="$(cat "$(grep -l '"mode": "resume"' "$SOLO_DIR"/runs/*.json)")"
assert_contains "$WT_RESUME" '"projectPath": ""' "worktree resume has no project override"
assert_contains "$WT_RESUME" "\"cwd\": \"$WT\"" "worktree resume preserves execution path"

SOLO_DIR="$TMP_ROOT/standard"
SOLO_ARGS="$SOLO_DIR/mock.args"
mkdir "$SOLO_DIR"
solo_cli --set-role solo --scope project --cwd "$WORK_REPO" >/dev/null
assert_line "$(solo_cli --cwd "$WORK_REPO" --isolated-dir "$EXTRA_DIR" --role standard --prompt Once)" \
  "role: standard (cli)" "isolated standard exception"
assert_solo_blocked "${SOLO_RESUME[@]}"
assert_line "$(MOCK_CODEX_WORKDIR="" solo_cli "${SOLO_RESUME[@]}" --role standard --prompt Resume)" \
  "status: ok (exit 0)" "resume without workdir"
RESUME_FILE="$(grep -l '"mode": "resume"' "$SOLO_DIR"/runs/*.json)"
RESUME_JSON="$(cat "$RESUME_FILE")"
assert_contains "$RESUME_JSON" "\"projectPath\": \"$WORK_REPO\"" "resume preserves project"
assert_contains "$RESUME_JSON" "\"cwd\": \"$EXTRA_DIR\"" "resume preserves isolated execution path"
assert_solo_blocked "${SOLO_RESUME[@]}"

solo_cli "${SOLO_RESUME[@]}" --cwd "$CALLER_DIR" --prompt Explicit >/dev/null
EXPLICIT_FILE="$(grep -l '"promptPreview": "Explicit"' "$SOLO_DIR"/runs/*.json)"
assert_contains "$(cat "$EXPLICIT_FILE")" '"projectPath": ""' "explicit cwd clears isolated project override"

echo "Isolated wrapper tests: $PASS passed, $FAIL failed"
[[ "$FAIL" -eq 0 ]]
