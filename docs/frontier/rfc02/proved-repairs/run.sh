#!/usr/bin/env bash
# Run from any directory. Each project exports into its own new directory.
set -euo pipefail
level=$(ps -o ni= -p "$$")
[[ $level =~ ^[[:space:]]*-?[0-9]+[[:space:]]*$ ]] || exit 1
if (( level < 19 )); then
    exec nice -n 19 bash "$0" "$@"
fi
JULIA_TREE=$(cd "${JULIA_TREE:?set JULIA_TREE to the Julia checkout}" && pwd)
RATTLE=$(cd "${RATTLE:?set RATTLE to the Rattle checkout}" && pwd)
export JULIA_TREE RATTLE
export JULIA_BIN=${JULIA_BIN:-$JULIA_TREE/usr/bin/julia}
export ANTT=${ANTT:-antt}
for tool in "$JULIA_BIN" "$ANTT" git bun sha256sum patch awk grep sed diff cmp; do
    command -v "$tool" >/dev/null || { echo "Cannot find $tool" >&2; exit 1; }
done
JULIA_BIN=$(realpath "$(command -v "$JULIA_BIN")")
ANTT=$(realpath "$(command -v "$ANTT")")
export OPENBLAS_NUM_THREADS=1 JULIA_NUM_THREADS=1
export CHECK_CACHE=--no-cache
if [[ ${1:-} == --warm ]]; then
    CHECK_CACHE=
    shift
fi
root=${EVAL_WORK:-${TMPDIR:-/tmp}}
mkdir -p "$root"
EVAL_WORK=$(mktemp -d "$(cd "$root" && pwd)/repairs.XXXXXXXX")
export EVAL_WORK
cd "$(dirname "$0")"
printf 'Scratch %s\n' "$EVAL_WORK"
"$ANTT" --version
build=f749cbccfe3913bcc24a7c57be4dc5479af019fb
runtime=$("$JULIA_BIN" -O1 --startup-file=no --threads=1 -e 'print(Base.GIT_VERSION_INFO.commit)')
if [[ $runtime != "$build" ]]; then
    echo "Expected Julia $build, got $runtime" >&2
    exit 1
fi

if (( $# == 0 )); then
    set -- next gcd fold tag prev integer reverse slice singleton
fi
for part in "$@"; do
    case "$part" in
        gcd) script=check.sh ;;
        next|fold|tag|prev|integer|reverse|slice|singleton) script=run.sh ;;
        *) echo "Unknown project $part" >&2; exit 1 ;;
    esac
    printf '\nChecking %s %s\n' "$part" "${CHECK_CACHE:---warm}"
    TIMEFORMAT="$part  %3R s elapsed  %3U s user  %3S s system"
    time bash "$part/$script"
    if [[ $part == integer ]]; then
        "$JULIA_BIN" -O1 --startup-file=no --threads=1 integer/compare.jl
    fi
done
printf '\nPassed %s\n' "$*"
