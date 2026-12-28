#!/usr/bin/env bash
# Work in a fresh copy, including the definition and both Julia exports.
set -euo pipefail
keep=no
for option do
  case "$option" in
    --warm) ;;
    --keep) keep=yes ;;
    *) echo "usage: $0 [--warm] [--keep]" >&2; exit 2 ;;
  esac
done
: "${RC2:?Set RC2 to Julia 1.14.0-rc2}"
: "${ANTT:?Set ANTT to the checker}"
export OPENBLAS_NUM_THREADS=1 JULIA_NUM_GC_THREADS=1
[[ $("$RC2" --startup-file=no --threads=1 -e 'print(VERSION)') == 1.14.0-rc2 ]] ||
  { echo "RC2 must be Julia 1.14.0-rc2" >&2; exit 1; }
if [[ -n ${WORK:-} ]]; then
  mkdir -p "$WORK"
  WORK=$(mktemp -d "$(realpath "$WORK")/fixed-sum.XXXXXXXX")
else
  WORK=$(mktemp -d)
fi
export WORK
[[ $keep == yes ]] || trap 'rm -rf -- "$WORK"' EXIT
nice -n 19 bun "$(dirname "$0")/check.ts" "$@"
