#!/usr/bin/env bash
# Leave the staged project and any program logs in a fresh directory.
set -euo pipefail
# Large parsed fixtures need more native stack during normalization.
ulimit -S -s 524288
here=$(cd "$(dirname "$0")" && pwd)
flags=()
programs=false
sample=false
for arg in "$@"; do
    case "$arg" in
        --no-cache) flags+=(--no-cache) ;;
        --programs) programs=true ;;
        --sample) sample=true ;;
        *) echo "usage: run.sh [--no-cache] [--programs] [--sample]" >&2; exit 2 ;;
    esac
done
export GIT_NO_LAZY_FETCH=1
rev=efe4369133bd410932b49cc7b4b24c499598dc52
common=$(git -C "$here" rev-parse --path-format=absolute --git-common-dir)
RATTLE=${RATTLE:-$common/../../rattle}
if [[ ! -f $RATTLE/rattle/logic/generated/antt-project.json ]]; then
    echo "Set RATTLE to the Rattle checkout with generated logic." >&2
    exit 2
fi
RATTLE=$(realpath "$RATTLE")
export RATTLE
checker=${ANTT:-$HOME/.local/share/rattle-toolchains/3237c149/antt}
if [[ -z ${ANTT:-} && ! -x $checker ]]; then checker=antt; fi
command -v "$checker" >/dev/null || { echo "Set ANTT to the AnTT executable." >&2; exit 2; }
checker=$(realpath "$(command -v "$checker")")
if [[ -n ${EVAL_WORK:-} ]]; then
    TMPDIR=$(realpath "$EVAL_WORK")
    export TMPDIR
fi
scratch=$(mktemp -d -t source-methods.XXXXXXXX)
export EVAL_WORK
EVAL_WORK=$(realpath "$scratch")
echo "Working in $EVAL_WORK"
if "$programs"; then
    export OPENBLAS_NUM_THREADS=1 JULIA_NUM_GC_THREADS=1
    bash "$here/examples/programs.sh"
fi
cd "$(git -C "$here" rev-parse --show-toplevel)"
if "$sample"; then bash "$here/census/run.sh" "$EVAL_WORK/census"; fi
git archive "$rev" crates/{rattle/{facts,show},math/{nat,bigint,bigfloat},util/{numtext,utf8,unicode,normalize},verne/{semantics,base,lexer,syntax,ast,types,ir,dispatch,xir,eval,lower,platform,cli}} |
    tar -x -C "$EVAL_WORK"
cd "$EVAL_WORK"
# These three proofs postdate the archive. They use its evaluator unchanged.
cp "$here"/walk/lemmas/*.antt crates/verne/eval/lemmas/
printf 'pub mod Limits\npub mod Fuel\npub mod Output\n' >> crates/verne/eval/specs/Lemmas.antt
project=$(bun "$here/tools/stage.ts")
source "$here/tools/legacy.sh"
mkdir "$project/src"
for file in "$here"/{walk,joining,calls,control,placement,methods,files,examples}/*.antt legacy/*.antt; do
    # legacy.sh appends the pinned theorem to this module.
    [[ $file != "$here/control/OldRoot.antt" ]] || continue
    name=$(basename "$file" .antt)
    test ! -e "$project/src/$name.antt"
    cp "$file" "$project/src/"
    echo "pub mod $name" >> "$project/src/Lib.antt"
done
if "$sample"; then bun "$here/census/draw.ts" "$EVAL_WORK/census" "$project"; fi
cd "$project"
# Computing Base from its text exceeds the default step budget.
"$checker" check -j 1 --process-memory 9GiB --step-limit 180000000 "${flags[@]}" src
