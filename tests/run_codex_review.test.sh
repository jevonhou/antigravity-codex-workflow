#!/usr/bin/env bash
set -euo pipefail

ROOT_DIR="$(CDPATH= cd -P -- "$(dirname -- "$0")/.." && pwd -P)"
TMP_ROOT="$(mktemp -d "${TMPDIR:-/tmp}/acw-review.XXXXXX")"
TMP_ROOT="$(CDPATH= cd -P -- "$TMP_ROOT" && pwd -P)"
trap 'rm -rf -- "$TMP_ROOT"' EXIT
export TMPDIR="$TMP_ROOT"
unset CODEX_WORKER_ACTIVE ANTIGRAVITY_CONVERSATION_ID CODEX_WORKER_ROLE CODEX_WORKER_ROLES_FILE CODEX_WORKER_PRESETS_FILE CODEX_WORKER_SANDBOX

# Invoke through a symlink with no review_state.sh next to it.
WRAPPER="$TMP_ROOT/worker link"
ln -s "$ROOT_DIR/skills/codex-worker/scripts/run_codex.sh" "$WRAPPER"
FAKE_BIN="$TMP_ROOT/bin"
WORK_REPO="$TMP_ROOT/non-git"
mkdir -p "$FAKE_BIN" "$WORK_REPO"
cat >"$FAKE_BIN/codex" <<'EOF'
#!/usr/bin/env bash
set -eu
printf '%s\n' "$@" >"$MOCK_CODEX_ARGS_FILE"
while [[ "$1" != -o ]]; do shift; done
printf '%s' "${MOCK_CODEX_REPORT-Review}" >"$2"
if [[ "${MOCK_CODEX_SLEEP:-0}" == 1 ]]; then exec sleep 10; fi
exit "${MOCK_CODEX_EXIT:-0}"
EOF
chmod +x "$FAKE_BIN/codex"

PASS=0
fail() { printf 'FAIL: %s\n' "$1" >&2; exit 1; }
assert_eq() {
  [[ "$1" == "$2" ]] || fail "$3 (expected '$2', got '$1')"
  PASS=$((PASS + 1))
}
assert_line() {
  grep -Fxq -- "$2" <<<"$1" || fail "$3 (missing line '$2' in '$1')"
  PASS=$((PASS + 1))
}
assert_contains() {
  [[ "$1" == *"$2"* ]] || fail "$3 (missing '$2' in '$1')"
  PASS=$((PASS + 1))
}
assert_not_contains() {
  [[ "$1" != *"$2"* ]] || fail "$3 (unexpected '$2' in '$1')"
  PASS=$((PASS + 1))
}

echo "Running offline review state tests..."
REVIEW_REPO="$TMP_ROOT/review 项目"
REVIEW_STATE="$TMP_ROOT/review-runs"
REVIEWS="$REVIEW_STATE/reviews.v1.tsv"
REVIEW_ARGS="$TMP_ROOT/review.args"
mkdir -p "$REVIEW_REPO/src"
git -C "$REVIEW_REPO" init -q
printf 'base\n' >"$REVIEW_REPO/code"
git -C "$REVIEW_REPO" add code
git -C "$REVIEW_REPO" -c user.name=Test -c user.email=test@example.invalid commit -q --no-gpg-sign -m base
REVIEW_HEAD="$(git -C "$REVIEW_REPO" rev-parse HEAD)"

review_cli() {
  PATH="$FAKE_BIN:$PATH" MOCK_CODEX_ARGS_FILE="$REVIEW_ARGS" CODEX_WORKER_STATE_DIR="$REVIEW_STATE" \
    bash "$WRAPPER" --cwd "$REVIEW_REPO" "$@" </dev/null
}

assert_review_rejected() {
  local expected="$1" message="$2" output rc=0
  shift 2
  : >"$REVIEW_ARGS"
  output="$(review_cli "$@" 2>&1)" || rc=$?
  assert_eq "$rc" "$expected" "$* exits $expected"
  assert_contains "$output" "$message" "$* explains rejection"
  assert_eq "$(cat "$REVIEW_ARGS")" "" "$* never starts Codex"
}

REVIEW_STATE=off assert_review_rejected 4 "Round 3" --mode review --review-round 3
assert_review_rejected 2 "invalid --milestone" --mode review --milestone ""
assert_review_rejected 2 "invalid --milestone" --mode review --milestone "unsafe/id"
assert_review_rejected 2 "requires --milestone" --reset-review-round
assert_eq "$([[ -e "$REVIEW_STATE" ]] && echo created || echo absent)" absent "argument errors create no review state"

for disabled in off none 0; do
  REVIEW_STATE="$disabled" assert_review_rejected 2 "CODEX_WORKER_STATE_DIR" --mode review --milestone M2
  REVIEW_STATE="$disabled" assert_review_rejected 2 "CODEX_WORKER_STATE_DIR" --milestone M2 --reset-review-round
done
assert_review_rejected 2 "--review-round requires" --stage plan --review-round 1 --prompt Plan
assert_review_rejected 2 "--review-round requires" --milestone M2 --reset-review-round --review-round 2
# Solo must win before milestone setup, even over a requested reset or invalid next round.
CODEX_WORKER_ROLE=solo assert_review_rejected 2 "--role standard" --mode review --milestone M:1.a-b_c --review-round 2
assert_review_rejected 2 "solo" --stage review --milestone M:1.a-b_c --role solo --prompt Review
assert_eq "$([[ -e "$REVIEW_STATE" ]] && echo created || echo absent)" absent "solo creates no review state or lock"
assert_review_rejected 4 "complete Round 1" --mode review --milestone M:1.a-b_c --review-round 2
assert_review_rejected 2 "must not overwrite" --prompt Exec --out "$REVIEWS"

R1="$(MOCK_CODEX_REPORT=$'SIGN-OFF: PASS\nARCHITECTURE: PASS\nSIGN-OFF: BLOCK (0 P0, 1 P1)' \
  review_cli --stage review --milestone M:1.a-b_c --cwd "$REVIEW_REPO/src" --prompt 'Review')"
assert_line "$R1" "milestone: M:1.a-b_c" "review reports the milestone"
assert_line "$R1" "review_round: 1" "first review defaults to Round 1"
assert_line "$R1" "sign_off: BLOCK" "last sign-off wins without a trailing newline"
assert_line "$R1" "architecture: PASS" "architecture is independent of sign-off"
assert_line "$R1" "review_verdict: BLOCK" "sign-off blocks despite successful execution"
assert_not_contains "$(cat "$REVIEW_ARGS")" "--milestone" "review metadata stays local"
R1_RECORD="$(cat "$REVIEWS")"
assert_contains "$R1_RECORD" "$REVIEW_REPO"$'\tM:1.a-b_c\t1\t'"$REVIEW_HEAD:" "nested cwd uses Git root and HEAD"
assert_review_rejected 4 "--review-round 2" --mode review --milestone M:1.a-b_c --review-round 1
assert_eq "$(cat "$REVIEWS")" "$R1_RECORD" "duplicate R1 leaves progress intact"

CODEX_WORKER_ROLE=solo assert_review_rejected 2 "solo" --mode review --milestone M:1.a-b_c --reset-review-round
CODEX_WORKER_ROLE=solo assert_review_rejected 2 "solo" --stage review --milestone M:1.a-b_c --prompt Review
assert_eq "$(cat "$REVIEWS")" "$R1_RECORD" "blocked reviews never reset or consume a round"
assert_eq "$(find "$REVIEW_STATE" -name '*.lock*')" "" "no review lock remains after solo rejection"

printf 'fix\n' >"$REVIEW_REPO/code"
R2="$(MOCK_CODEX_REPORT=$'ARCHITECTURE: PASS\nSIGN-OFF: PASS (0 P0, 0 P1)\n`ARCHITECTURE: BLOCK (1 structural violation)`\n' \
  review_cli --mode review --milestone M:1.a-b_c)"
assert_line "$R2" "review_round: 2" "review mode continues the same milestone"
assert_line "$R2" "sign_off: PASS" "R2 functional pass"
assert_line "$R2" "architecture: BLOCK" "last architecture verdict wins"
assert_line "$R2" "review_verdict: BLOCK" "architecture veto overrides sign-off"
R2_JSON="$(cat "$(grep -l '"reviewRound": 2' "$REVIEW_STATE"/*.json)")"
for field in '"milestone": "M:1.a-b_c"' '"reviewRound": 2' '"signOff": "PASS"' '"architecture": "BLOCK"' '"reviewVerdict": "BLOCK"'; do
  assert_contains "$R2_JSON" "$field" "R2 state includes $field"
done
R2_RECORD="$(cat "$REVIEWS")"
assert_not_contains "$R2_RECORD" "$(cut -f4 <<<"$R1_RECORD")" "latest fingerprint reflects the diff"
assert_eq "$(cut -f2,3,5 <<<"$R2_RECORD")" $'M:1.a-b_c\t2\tBLOCK' "one current row per key"
printf 'more edits\n' >"$REVIEW_REPO/code"
assert_review_rejected 4 "Round 3" --stage review --milestone M:1.a-b_c --prompt Review
for round in 1 2; do
  assert_review_rejected 4 "completed Round 2" --mode review --milestone M:1.a-b_c --review-round "$round"
done
assert_eq "$(cat "$REVIEWS")" "$R2_RECORD" "rejections never advance or rewrite the snapshot"
REVIEW_FILES=("$REVIEW_STATE"/*.json)
assert_eq "${#REVIEW_FILES[@]}" 2 "only launched reviews have run records"

assert_review_rejected 4 "complete Round 1" --mode review --milestone M:1.a-b_c --reset-review-round --review-round 2
assert_eq "$(cat "$REVIEWS")" "$R2_RECORD" "invalid reset never erases R2"
PRIOR_REVIEW="$TMP_ROOT/prior-review.txt"
printf 'SIGN-OFF: PASS\n' >"$PRIOR_REVIEW"
FAILED_REVIEW_RC=0
DOUBLE_PASS=$'SIGN-OFF: PASS\nARCHITECTURE: PASS\n'
FAILED_REVIEW="$(MOCK_CODEX_EXIT=17 MOCK_CODEX_REPORT="$DOUBLE_PASS" review_cli --mode review --milestone M:1.a-b_c \
  --reset-review-round --out "$PRIOR_REVIEW")" || FAILED_REVIEW_RC=$?
assert_eq "$FAILED_REVIEW_RC" 17 "failed review propagates Codex exit code"
assert_line "$FAILED_REVIEW" "sign_off: UNKNOWN" "nonzero exit ignores this run's sign-off"
assert_line "$FAILED_REVIEW" "architecture: NONE" "nonzero exit ignores this run's architecture"
assert_line "$FAILED_REVIEW" "review_verdict: UNKNOWN" "partial double PASS cannot sign off"
assert_eq "$(cat "$PRIOR_REVIEW")" "SIGN-OFF: PASS" "failed run preserves prior --out"
assert_eq "$(cat "$REVIEWS")" "$R2_RECORD" "failed restart preserves the completed round"
assert_review_rejected 2 "must not overwrite" --mode review --milestone M2 --log "$REVIEWS"
ln "$REVIEWS" "$TMP_ROOT/alias"
assert_review_rejected 2 "must not overwrite" --prompt Exec --log "$TMP_ROOT/alias"
assert_review_rejected 2 "must not overwrite" --prompt Exec --out "$REVIEWS"
assert_eq "$(cat "$REVIEWS")" "$R2_RECORD" "ordinary runs cannot clobber reviews"
assert_not_contains "$(review_cli --stage plan --milestone M2 --prompt Plan)" "review_verdict:" "planning does not count as review"
NEXT_REVIEW="$(MOCK_CODEX_REPORT='SIGN-OFF: PASS' review_cli --mode review --milestone M2)"
assert_line "$NEXT_REVIEW" "review_round: 1" "new milestone starts at R1"
assert_line "$NEXT_REVIEW" "architecture: NONE" "missing architecture is NONE"
assert_line "$NEXT_REVIEW" "review_verdict: UNKNOWN" "formal sign-off requires architecture"
: >"$REVIEW_ARGS"
review_cli --reset-review-round --milestone M:1.a-b_c >/dev/null
assert_eq "$(cat "$REVIEW_ARGS")" "" "standalone authorized reset never starts Codex"
assert_eq "$(cut -f2,3,5 "$REVIEWS")" $'M2\t1\tUNKNOWN' "reset preserves other milestones"
assert_line "$(review_cli --mode review --milestone M:1.a-b_c)" "review_round: 1" "reset allows R1 again"
OTHER_REVIEW="$(MOCK_CODEX_REPORT='ARCHITECTURE: PASS' review_cli --mode review --milestone M2 --cwd "$WORK_REPO")"
assert_line "$OTHER_REVIEW" "review_verdict: UNKNOWN" "architecture alone cannot sign off"
assert_line "$(cat "$REVIEWS")" "$WORK_REPO"$'\tM2\t1\tnone\tUNKNOWN' "non-Git project gets independent progress"

SOLO_REVIEW="$(CODEX_WORKER_ROLE=solo review_cli --mode review --role standard --milestone solo-test)"
assert_line "$SOLO_REVIEW" "review_round: 1" "explicit review exception runs normally"
: >"$REVIEW_ARGS"
assert_line "$(CODEX_WORKER_ROLE=solo review_cli --reset-review-round --milestone solo-test)" \
  "review_round: reset" "standalone reset is allowed in solo"
assert_not_contains "$(cat "$REVIEWS")" "solo-test" "standalone reset removes the selected round"
assert_eq "$(cat "$REVIEW_ARGS")" "" "solo reset never starts Codex"
assert_eq "$(find "$REVIEW_STATE" -name '*.lock*')" "" "solo reset releases all locks"

# Bare sign-off is sufficient only for an auxiliary review.
AUX="$(REVIEW_STATE=off MOCK_CODEX_REPORT='SIGN-OFF: PASS' review_cli --mode review)"
assert_line "$AUX" "review_verdict: PASS" "offline single-marker review"
BEFORE_AUX="$(cat "$REVIEWS")"
assert_line "$(MOCK_CODEX_REPORT='SIGN-OFF: PASS' review_cli --stage review --prompt Check)" \
  "review_verdict: PASS" "untracked auxiliary review with storage enabled"
assert_eq "$(cat "$REVIEWS")" "$BEFORE_AUX" "auxiliary reviews never persist a round"

check_verdict() {
  local result
  result="$(MOCK_CODEX_REPORT="$2" review_cli --mode review --milestone "$1")"
  assert_line "$result" "review_verdict: $3" "$1 verdict"
  assert_eq "$(awk -F '\t' -v id="$1" '$2 == id {print $5}' "$REVIEWS")" "$3" "$1 persisted verdict"
}
check_verdict markup $' - **SIGN-OFF: PASS (0 P0, 0 P1)**\r\n* `ARCHITECTURE: PASS`' PASS
check_verdict labels $'**SIGN-OFF:** **PASS**\n1. **ARCHITECTURE**: `PASS`' PASS
check_verdict nested $'- **`SIGN-OFF: PASS`**\n__ARCHITECTURE: PASS__' PASS
check_verdict suffix "${DOUBLE_PASS}SIGN-OFF: PASS-with-reservations" UNKNOWN
check_verdict pending "${DOUBLE_PASS}ARCHITECTURE: pending" UNKNOWN
check_verdict extra $'SIGN-OFF: PASS (0 P0, 0 P1) but wait\nARCHITECTURE: PASS' UNKNOWN
check_verdict veto 'ARCHITECTURE: BLOCK (2 structural violations)' BLOCK
check_verdict function 'SIGN-OFF: BLOCK' BLOCK
check_verdict sticky_signoff $'SIGN-OFF: BLOCK (0 P0, 1 P1)\nSIGN-OFF: PASS (0 P0, 0 P1)\nARCHITECTURE: PASS' BLOCK
check_verdict sticky_arch $'ARCHITECTURE: BLOCK (1 structural violation)\nSIGN-OFF: PASS (0 P0, 0 P1)\nARCHITECTURE: PASS' BLOCK
check_verdict fail_alias $'SIGN-OFF: FAIL\nARCHITECTURE: FAIL' BLOCK
check_verdict fail_sticky $'SIGN-OFF: FAIL (1 P1)\nSIGN-OFF: PASS (0 P0, 0 P1)\nARCHITECTURE: PASS' BLOCK
check_verdict fail_malformed $'SIGN-OFF: FAIL-soft\nARCHITECTURE: PASS' UNKNOWN
check_verdict fenced_example $'```text\nSIGN-OFF: BLOCK (0 P0, 1 P1)\nARCHITECTURE: BLOCK (1 structural violation)\n```\nSIGN-OFF: PASS (0 P0, 0 P1)\nARCHITECTURE: PASS' PASS

BEFORE_EMPTY="$(cat "$REVIEWS")"
rc=0
EMPTY="$(MOCK_CODEX_REPORT='' review_cli --mode review --milestone empty 2>&1)" || rc=$?
assert_eq "$rc" 1 "success without a report cannot complete a review"
assert_contains "$EMPTY" "missing review report" "empty report diagnostic"
assert_eq "$(cat "$REVIEWS")" "$BEFORE_EMPTY" "empty report consumes no round"

# A failed delivery or atomic update must leave a usable report and a terminal run.
assert_failed_delivery() {
  local id="$1" target="$2" expected="$3" before output rc=0 saved state
  before="$(cat "$REVIEWS")"
  output="$(MOCK_CODEX_REPORT="$DOUBLE_PASS" review_cli --mode review --milestone "$id" --out "$target" 2>&1)" || rc=$?
  assert_eq "$rc" 1 "$id fails the wrapper"
  assert_contains "$output" "$expected" "$id diagnostic"
  assert_line "$output" "status: failed (exit 1)" "$id report status"
  assert_line "$output" "review_verdict: UNKNOWN" "$id cannot sign off"
  assert_contains "$output" "$DOUBLE_PASS" "$id prints the complete report"
  assert_eq "$(cat "$REVIEWS")" "$before" "$id leaves rounds unchanged"
  saved="$(sed -n 's/^out_file: //p' <<<"$output")"
  assert_eq "$(cat "$saved")" "${DOUBLE_PASS%$'\n'}" "$id report survives cleanup"
  state="$(grep -l "\"milestone\": \"$id\"" "$REVIEW_STATE"/*.json)"
  node -e '
    const [path, saved] = process.argv.slice(1);
    const d = JSON.parse(require("fs").readFileSync(path, "utf8"));
    if (d.status !== "failed" || d.exitCode !== 1 || d.childPid !== null ||
        !Number.isFinite(Date.parse(d.finishedAt)) || d.reviewVerdict !== "UNKNOWN" ||
        d.outFile !== saved) throw Error(JSON.stringify(d));
  ' "$state" "$saved"
}

# A regular file as parent of the symlink target fails even for privileged test users.
ln -s "$REVIEW_ARGS/no-parent" "$TMP_ROOT/unwritable"
assert_failed_delivery copy "$TMP_ROOT/unwritable" "failed to deliver report"
assert_line "$(review_cli --mode review --milestone copy --review-round 1)" "review_round: 1" "copy failure can retry R1"
assert_line "$(review_cli --mode review --milestone copy --review-round 2)" "review_round: 2" "explicit R2 follows R1"

mkdir "$REVIEWS.lock"
: >"$REVIEWS.lock/pid-$$"
assert_failed_delivery locked "$TMP_ROOT/locked.txt" "timed out waiting for reviews lock"
assert_eq "$(cat "$TMP_ROOT/locked.txt")" "${DOUBLE_PASS%$'\n'}" "--out precedes the shared lock"
rm "$REVIEWS.lock/pid-$$"
rmdir "$REVIEWS.lock"

# Fail only the snapshot rename. JSON publication and lock acquisition still use real mv.
cat >"$FAKE_BIN/mv" <<'EOF'
#!/usr/bin/env bash
if [[ "${!#}" == "$CODEX_WORKER_STATE_DIR/reviews.v1.tsv" ]]; then exit 7; fi
exec /bin/mv "$@"
EOF
chmod +x "$FAKE_BIN/mv"
assert_failed_delivery rename "$TMP_ROOT/rename.txt" "failed to update reviews.v1.tsv"
rm "$FAKE_BIN/mv"
assert_line "$(review_cli --mode review --milestone rename)" "review_round: 1" "failed rename can retry R1"

# Wait for running state before cancellation so both the JSON and milestone lock are exercised.
BEFORE_INTERRUPT="$(cat "$REVIEWS")"
PATH="$FAKE_BIN:$PATH" MOCK_CODEX_ARGS_FILE="$REVIEW_ARGS" MOCK_CODEX_SLEEP=1 CODEX_WORKER_STATE_DIR="$REVIEW_STATE" \
  bash "$WRAPPER" --cwd "$WORK_REPO" --stage review --milestone interrupted --prompt Wait >"$TMP_ROOT/interrupt.log" 2>&1 &
pid=$!
for _ in {1..80}; do
  if grep -ql '"milestone": "interrupted"' "$REVIEW_STATE"/*.json; then break; fi
  sleep 0.05
done
kill -TERM "$pid"
rc=0
wait "$pid" || rc=$?
assert_eq "$rc" 143 "interrupted review propagates TERM"
assert_eq "$(cat "$REVIEWS")" "$BEFORE_INTERRUPT" "interruption never advances review progress"
INTERRUPTED="$(cat "$(grep -l '"milestone": "interrupted"' "$REVIEW_STATE"/*.json)")"
assert_contains "$INTERRUPTED" '"status": "interrupted"' "terminal interruption state"
assert_contains "$INTERRUPTED" '"reviewVerdict": "UNKNOWN"' "interruption cannot sign off"
assert_eq "$(find "$REVIEW_STATE" -name 'reviews.v1.tsv.*')" "" "all review locks and temporary files released"
echo "Passed: $PASS, Failed: 0"
