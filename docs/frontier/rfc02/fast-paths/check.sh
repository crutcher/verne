#!/bin/bash
set -euo pipefail
cd "$(dirname "$0")"
export RATTLE=${RATTLE:-$(cd "$(git rev-parse --path-format=absolute --git-common-dir)/.." && pwd)/../rattle}
run=$(mktemp -d "${EVAL_WORK:?set EVAL_WORK to a work folder}/check.XXXXXX")
trap 'rm -rf -- "$run"' EXIT
[[ -f "$EVAL_WORK/MethodsImage.antt" && -f "$EVAL_WORK/DigitsImage.antt" ]] || ./image.sh
pin=$PWD/image.sha256
(cd "$EVAL_WORK" && sha256sum -c "$pin") || { echo "error: the exporter makes other images than the ones these proofs are checked for: see README.md, Reproduce" >&2; exit 1; }
nice -n 19 bun mount.ts "$run"
cd "$run"
/usr/bin/time -f '%e s, %M KB' nice -n 19 "${ANTT:-$HOME/.local/share/rattle-toolchains/3237c149/antt}" check -j 2 --process-memory 4GiB "${@:-src}"
