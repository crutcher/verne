#!/usr/bin/env bash
# The compiler, proofs and bench depend on one-evaluator. Stage its
# pinned checkout alongside this tree's melt sources, all in scratch.
set -euo pipefail
cd "$(dirname "$0")/../../../.."
: "${EVAL_WORK:?Set EVAL_WORK to a scratch directory}" "${RATTLE:?Set RATTLE to the Rattle checkout}"
: "${KIT:?Set KIT to the Rattle kit}"
mkdir -p "$EVAL_WORK"
work=$(mktemp -d "$(realpath "$EVAL_WORK")/melt.XXXXXX")
echo "Replay in $work"
engine=cf148c7f598e0d1be55e5b7473835673c63d2b7a
front=docs/frontier/rfc02
git archive "$engine" .bazelignore .bazelrc .bazelversion BUILD.bazel MODULE.bazel \
    bazel tools/bazel crates "$front"/{one-evaluator,stackless,definition} | tar -xC "$work"
cp -R "$front"/{fast-paths,melt,melt-main,melt-proof,unknown-inputs} "$work/$front/"
(cd "$work" && bazel --batch build --jobs=1 --override_module=rattle="$RATTLE/rattle" \
    //docs/frontier/rfc02/melt-proof/checker/bench)
for ref in df4811234e33e29e3896541c6fc7e69ad338e907 5711185c01f23e95e51efa8daa6ddd7da2ab9ed7; do
    export EVAL_WORK="$work/$ref"
    export TERM_DIR="$EVAL_WORK" SOURCE="$EVAL_WORK/main" LOWER="$EVAL_WORK/lower"
    bash "$front/melt-main/source.sh" "$ref"
    (
        cd "$work/$front/melt-main"
        bash driver.sh
        bun run.ts
        bun finish.ts "$EVAL_WORK"/moves-*
    )
done
