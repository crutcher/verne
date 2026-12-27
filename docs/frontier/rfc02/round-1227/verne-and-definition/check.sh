#!/usr/bin/env bash
# Run with nice -n 19. The optional argument reuses a prior pair of images.
set -euo pipefail
cd "$(dirname "$0")"
: "${EVAL_WORK:?Set EVAL_WORK to an existing absolute scratch directory}"
export GIT_NO_LAZY_FETCH=1 JULIA_PKG_OFFLINE=true OPENBLAS_NUM_THREADS=1 JULIA_NUM_GC_THREADS=1
antt=${ANTT:-$HOME/.local/share/rattle-toolchains/3237c149/antt}
if [[ $# == 0 ]]; then
    images=$(mktemp -d "$EVAL_WORK/images-XXXXXX")
    echo "Images in $images"
    bash export.sh "$images"
else
    images=$1
fi
pins=$PWD/images.sha256
(cd "$images" && sha256sum --check "$pins")
project=$(bun stage.ts "$images")
echo "AnTT project in $project"
cd "$project"
timeout -k 1 110s "$antt" check -j 2 --process-memory 4GiB --no-cache src
