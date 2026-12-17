#!/usr/bin/env bash
# Sourced by run_codex.sh. Resolve session and project roles and manage the shared TSV.

check_role_path() {
  local LC_ALL=C
  [[ "$1" != *[[:cntrl:]]* ]] || role_error "invalid control character in ${2:-role project path}"
}

validate_role() {
  case "$1" in
    standard|swapped|supervisor|codex-lead|solo) ;;
    *) role_error "invalid role profile (expected standard|swapped|supervisor|codex-lead|solo)" ;;
  esac
}

# macOS Bash 3.2 compares whole seconds only. Use BSD stat for close writes
# and break remaining ties by the sorted run IDs.
older_record() {
  [[ -n "$2" ]] || return 1
  [[ "$2" -nt "$1" ]] && return 0
  [[ "$OSTYPE" == darwin* && ! "$1" -nt "$2" ]] &&
    [[ "$(stat -f %Fm "$1" 2>/dev/null)" < "$(stat -f %Fm "$2" 2>/dev/null)" ]]
}

session_record_path() {
  local key="$1" data="$2" encoded="$3" decoded
  if [[ "$encoded" == *\\* ]]; then
    # The wrapper itself only escapes quotes and backslashes in physical paths.
    if ! decoded="$(read_json_string "$key" 2>/dev/null <<< "$data")"; then
      decoded="${encoded//\\\"/\"}"
      decoded="${decoded//\\\\/\\}"
    fi
  else
    decoded="$encoded"
  fi
  normalize_role_path "$decoded"
}

# Match whole fields in flat wrapper records. Older records can have a cwd
# without a role, so select the newest usable value of each independently.
restore_session_role() {
  local LC_ALL=C file data newest="" cwd_file="" cwd_data=""
  SESSION_PROJECT_PATH=""
  SESSION_EXEC_CWD=""
  local object_re='^[[:space:]]*\{.*\}[[:space:]]*$'
  local session_re='[{,][[:space:]]*"sessionId"[[:space:]]*:[[:space:]]*"([0-9a-fA-F-]+)"[[:space:]]*[,}]'
  local role_re='[{,][[:space:]]*"role"[[:space:]]*:[[:space:]]*"(standard|swapped|supervisor|codex-lead|solo)"[[:space:]]*[,}]'
  local cwd_re='[{,][[:space:]]*"cwd"[[:space:]]*:[[:space:]]*"(/([^"\\]|\\.)*)"[[:space:]]*[,}]'
  local project_re="${cwd_re/cwd/projectPath}"
  [[ -d "$STATE_DIR" ]] || return 0
  for file in "$STATE_DIR"/*.json; do
    [[ -f "$file" && ! -L "$file" && -r "$file" ]] || continue
    if [[ "$newest" -nt "$file" && ( "$CWD_SET" -eq 1 || "$cwd_file" -nt "$file" ) ]]; then continue; fi
    if IFS= read -r -d '' data < "$file"; then continue; fi
    [[ "$data" =~ $object_re ]] || continue
    [[ "$data" =~ $session_re && "${BASH_REMATCH[1]}" == "$SESSION_ID" ]] || continue
    if [[ "$CWD_SET" -eq 0 ]] && ! older_record "$file" "$cwd_file" &&
       [[ "$data" =~ $project_re || "$data" =~ $cwd_re ]]; then
      cwd_file="$file"
      cwd_data="$data"
    fi
    if ! older_record "$file" "$newest" && [[ "$data" =~ $role_re ]]; then
      SESSION_ROLE="${BASH_REMATCH[1]}"
      newest="$file"
    fi
  done
  # Keep both paths from the same record. An empty projectPath clears any older override.
  if [[ "$cwd_data" =~ $project_re ]]; then
    SESSION_PROJECT_PATH="$(session_record_path projectPath "$cwd_data" "${BASH_REMATCH[1]}")"
  fi
  if [[ "$cwd_data" =~ $cwd_re ]]; then
    SESSION_EXEC_CWD="$(session_record_path cwd "$cwd_data" "${BASH_REMATCH[1]}")"
  fi
  SESSION_CWD="${SESSION_PROJECT_PATH:-$SESSION_EXEC_CWD}"
}

read_role_env() {
  CODEX_WORKER_ROLE="$(trim_env "${CODEX_WORKER_ROLE:-}")"
  if [[ -n "$CODEX_WORKER_ROLE" ]]; then validate_role "$CODEX_WORKER_ROLE"; fi
}

has_project_solo() {
  local i
  for ((i=0; i<${#ROLE_VALUES[@]}; i++)); do
    if [[ "${ROLE_VALUES[i]}" == solo ]]; then return 0; fi
  done
  return 1
}

resolve_run_role() {
  local SESSION_ROLE=""
  [[ -z "$ROLE_SCOPE" ]] || role_error "--scope requires a role operation"
  if [[ -n "$ROLE" ]]; then
    validate_role "$ROLE"
    ROLE_SOURCE=cli
  fi
  if [[ "$MODE" == resume && -n "$SESSION_ID" && "$ROLE" != solo && ( -z "$ROLE" || "$CWD_SET" -eq 0 ) ]]; then
    restore_session_role
  fi
  if [[ -z "$ROLE" ]]; then
    read_role_env
    if [[ -z "$CODEX_WORKER_ROLE" ]]; then
      resolve_role_file
      read_roles
      if [[ "$MODE" == resume && -z "${LOOKUP_CWD:-$SESSION_CWD}" ]] && has_project_solo; then
        role_error "project-scoped solo rules exist and session cwd is unknown; pass --cwd <dir> or --role standard (or another non-solo role)."
      fi
    fi
    effective_role "${LOOKUP_CWD:-$SESSION_CWD}"
    # Frozen roles survive ordinary switches, but cannot override current solo policy.
    if [[ "$ROLE" != solo && -n "$SESSION_ROLE" ]]; then
      ROLE="$SESSION_ROLE"
      ROLE_SOURCE="session:$SESSION_ID"
    fi
  fi
  [[ "$ROLE" != solo ]] || role_error "solo mode blocks Codex. For a single run, pass --role standard or another non-solo role."
}

# Follow symlinks before folding the missing suffix, including deleted checkouts.
normalize_role_path() {
  local dir="$1" part result="" rest=""
  [[ "$dir" == /* ]] || role_error "invalid role project path"
  check_role_path "$dir"
  while [[ -n "$dir" ]]; do
    if [[ -d "$dir" ]] && result="$(resolve_existing_dir "$dir")"; then
      check_role_path "$result"
      result="${result%/}"
      break
    fi
    rest="/${dir##*/}$rest"
    dir="${dir%/*}"
  done
  while [[ -n "$rest" ]]; do
    part="${rest%%/*}"
    if [[ "$rest" == */* ]]; then rest="${rest#*/}"; else rest=""; fi
    case "$part" in
      ''|.) ;;
      ..) result="${result%/*}" ;;
      *) result="$result/$part" ;;
    esac
  done
  printf '%s' "${result:-/}"
}

resolve_role_file() {
  [[ -n "$STATE_DIR" ]] || return 0
  if [[ "${CODEX_WORKER_ROLES_FILE+x}" == x ]]; then
    ROLE_FILE="$(trim_env "$CODEX_WORKER_ROLES_FILE")"
  else
    ROLE_FILE="${STATE_DIR%/*}/roles.v1.tsv"
  fi
  if is_disabled_flag "$ROLE_FILE"; then ROLE_FILE=""; return 0; fi
  ROLE_FILE="$(normalize_role_path "$(to_abs_raw "$ROLE_FILE")")"
}

read_roles() {
  local LC_ALL=C line key value data="" n=0 i found
  [[ -e "$ROLE_FILE" ]] || return 0
  [[ -f "$ROLE_FILE" ]] || role_error "expected a role file"
  # read -d '' stops only on NUL. Parse the same snapshot, even if a writer
  # replaces the file while we are reading it.
  [[ -r "$ROLE_FILE" ]] || role_error "cannot read role file"
  if IFS= read -r -d '' data < "$ROLE_FILE"; then role_error "invalid NUL byte in roles.v1.tsv"; fi
  while IFS= read -r line || [[ -n "$line" ]]; do
    n=$((n + 1))
    case "$n:$line" in
      1:$'version\t1') ;;
      2:$'revision\t'*)
        value="${line#*$'\t'}"
        [[ "$value" =~ ^[0-9]+$ ]] || role_error "invalid role revision"
        value="${value#"${value%%[!0]*}"}"
        [[ ${#value} -le 16 && "${value:-0}" -le 9007199254740991 ]] || role_error "invalid role revision"
        ROLE_REVISION="${value:-0}" ;;
      3:$'global\t'*)
        ROLE_GLOBAL="${line#*$'\t'}"
        validate_role "$ROLE_GLOBAL" ;;
      *:$'project\t'*)
        [[ "$n" -gt 3 ]] || role_error "invalid roles.v1.tsv header"
        value="${line#*$'\t'}"
        key="$(normalize_role_path "${value%$'\t'*}")"
        value="${value##*$'\t'}"
        validate_role "$value"
        found=0
        for ((i=0; i<${#ROLE_DIRS[@]}; i++)); do
          if [[ "${ROLE_DIRS[i]}" == "$key" ]]; then
            ROLE_VALUES[i]="$value"
            found=1
            break
          fi
        done
        if [[ "$found" -eq 0 ]]; then
          ROLE_DIRS+=("$key")
          ROLE_VALUES+=("$value")
        fi ;;
      *) role_error "invalid roles.v1.tsv row" ;;
    esac
  done <<< "${data%$'\n'}"
  [[ "$n" -ge 3 ]] || role_error "invalid roles.v1.tsv header"
}

match_role_project() {
  local target="$1" key i
  for ((i=0; i<${#ROLE_DIRS[@]}; i++)); do
    key="${ROLE_DIRS[i]}"
    [[ -n "$key" ]] || continue
    if [[ "$target" == "$key" || "$target" == "${key%/}/"* ]] && [[ ${#key} -ge ${#ROLE_PROJECT} ]]; then
      ROLE_PROJECT="$key"
      ROLE="${ROLE_VALUES[i]}"
      ROLE_SOURCE="project:$key"
    fi
  done
}

resolve_disk_role() {
  local target="$1"
  ROLE_PROJECT=""
  ROLE="${ROLE_GLOBAL:-standard}"
  ROLE_SOURCE=default
  if [[ -n "$ROLE_GLOBAL" ]]; then ROLE_SOURCE=global; fi
  if [[ -n "$target" && ${#ROLE_DIRS[@]} -gt 0 ]]; then
    match_role_project "$target"
    if [[ -z "$ROLE_PROJECT" ]]; then match_role_project "$(resolve_git_main_root "$target")"; fi
  fi
}

effective_role() {
  if [[ -n "$CODEX_WORKER_ROLE" ]]; then
    ROLE="$CODEX_WORKER_ROLE"
    ROLE_SOURCE=env
    ROLE_PROJECT=""
  else
    resolve_disk_role "$1"
  fi
}

write_role() {
  local key="" i
  if [[ "$ROLE_SCOPE" == project ]]; then
    key="$LOOKUP_CWD"
    if [[ "$CWD_SET" -eq 0 ]]; then
      key="$(git -C "$CWD" rev-parse --show-toplevel 2>/dev/null || pwd -P)"
    fi
    key="$(normalize_role_path "$key")"
  fi
  # Swap the persisted role, independent of temporary environment overrides.
  if [[ "$ROLE_ACTION" == --swap-role ]]; then
    resolve_disk_role "$key"
    case "$ROLE" in
      standard) ROLE_VALUE=swapped ;;
      swapped|solo) ROLE_VALUE=standard ;;
      supervisor) ROLE_VALUE=codex-lead ;;
      codex-lead) ROLE_VALUE=supervisor ;;
    esac
  fi
  [[ "$ROLE_REVISION" -lt 9007199254740991 ]] || role_error "role revision limit reached"
  ROLE_REVISION=$((ROLE_REVISION + 1))
  if [[ -z "$key" ]]; then
    ROLE_GLOBAL="$ROLE_VALUE"
  else
    for ((i=0; i<${#ROLE_DIRS[@]}; i++)); do
      if [[ "${ROLE_DIRS[i]}" == "$key" ]]; then ROLE_DIRS[i]=""; fi
    done
    if [[ -n "$ROLE_VALUE" ]]; then
      ROLE_DIRS+=("$key")
      ROLE_VALUES+=("$ROLE_VALUE")
    fi
  fi
  ROLE_GLOBAL="${ROLE_GLOBAL:-standard}"
  LOCK_TMP="$(mktemp "$ROLE_FILE.tmp.XXXXXX")"
  {
    printf 'version\t1\nrevision\t%s\nglobal\t%s\n' "$ROLE_REVISION" "$ROLE_GLOBAL"
    for ((i=0; i<${#ROLE_DIRS[@]}; i++)); do
      if [[ -n "${ROLE_DIRS[i]}" ]]; then
        printf 'project\t%s\t%s\n' "${ROLE_DIRS[i]}" "${ROLE_VALUES[i]}"
      fi
    done
  } > "$LOCK_TMP"
  mv -f -- "$LOCK_TMP" "$ROLE_FILE"
}

role_command() {
  [[ -z "$ROLE" ]] || role_error "--role is only valid for a run"
  if [[ "$ROLE_ACTION" == --get-design-director ]]; then
    [[ -z "$ROLE_SCOPE" ]] || role_error "--scope requires a role operation"
    get_design_director
    return
  fi
  read_role_env
  resolve_role_file
  case "$ROLE_SCOPE" in
    ''|global|project) ;;
    *) role_error "expected --scope global|project" ;;
  esac
  if [[ "$ROLE_ACTION" != --get-role ]]; then
    if [[ "$ROLE_ACTION" == --clear-role ]]; then
      [[ "$ROLE_SCOPE" != global ]] || role_error "--clear-role requires project scope"
      ROLE_SCOPE=project
    fi
    if [[ "$ROLE_ACTION" == --set-role ]]; then validate_role "$ROLE_VALUE"; fi
    umask 077
    [[ -n "$ROLE_FILE" ]] || role_error "role storage is disabled"
    mkdir -p -- "$(dirname -- "$ROLE_FILE")"
    acquire_state_lock "$ROLE_FILE.lock" roles
  fi
  read_roles
  if [[ "$ROLE_ACTION" != --get-role ]]; then write_role; fi
  effective_role "$LOOKUP_CWD"
  printf 'profile: %s\nsource: %s\nprojectPath: %s\nrevision: %s\n' "$ROLE" "$ROLE_SOURCE" "$ROLE_PROJECT" "$ROLE_REVISION"
}
