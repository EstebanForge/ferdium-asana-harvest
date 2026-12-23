#!/usr/bin/env bash
set -euo pipefail

resolve_ferdium_dev_dir() {
  local os_name="${FERDIUM_OS_OVERRIDE:-$(uname -s)}"
  local base_dir

  case "${os_name}" in
    Darwin)
      base_dir="${HOME}/Library/Application Support/Ferdium"
      ;;
    Linux)
      base_dir="${XDG_CONFIG_HOME:-${HOME}/.config}/Ferdium"
      ;;
    MINGW*|MSYS*|CYGWIN*)
      if [[ -z "${APPDATA:-}" ]]; then
        echo "APPDATA is not set. Run scripts/install.ps1 in PowerShell instead." >&2
        exit 1
      fi
      if command -v cygpath >/dev/null 2>&1; then
        base_dir="$(cygpath -u "${APPDATA}")/Ferdium"
      else
        base_dir="${APPDATA}/Ferdium"
      fi
      ;;
    *)
      echo "Unsupported operating system: ${os_name}" >&2
      exit 1
      ;;
  esac

  printf '%s/recipes/dev\n' "${base_dir}"
}

main() {
  local repo_dir
  repo_dir="$(cd "$(dirname "${BASH_SOURCE[0]}")/.." && pwd)"

  local ferdium_dev_dir
  ferdium_dev_dir="$(resolve_ferdium_dev_dir)"

  if [[ "${1:-}" == "--print-target" ]]; then
    printf '%s/asana-harvest\n' "${ferdium_dev_dir}"
    return 0
  fi

  local target_link="${ferdium_dev_dir}/asana-harvest"
  mkdir -p "${ferdium_dev_dir}"

  if [[ -L "${target_link}" ]]; then
    rm "${target_link}"
  elif [[ -e "${target_link}" ]]; then
    echo "Refusing to overwrite existing non-symlink: ${target_link}" >&2
    exit 1
  fi

  ln -s "${repo_dir}" "${target_link}"
  echo "Linked ${target_link} -> ${repo_dir}"
  echo "Restart Ferdium and add 'Asana + Harvest' from Custom / Development recipes."
}

main "$@"
