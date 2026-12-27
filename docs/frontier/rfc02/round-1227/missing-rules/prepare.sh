#!/bin/bash
# From the repository root. Use a new work folder for a new experiment.
set -eu
: "${EVAL_WORK:?set EVAL_WORK to a scratch directory}"
case ${1:-Llvm} in
    Public) last=1 ;;
    Stream) last=2 ;;
    Lower) last=3 ;;
    Methods) last=4 ;;
    Llvm) last=5 ;;
    *) echo "Expected Public, Stream, Lower, Methods or Llvm" >&2; exit 2 ;;
esac
src=docs/frontier/rfc02/definition
dst=$EVAL_WORK/definition
mkdir -p "$EVAL_WORK"
mkdir "$dst"
cp -a "$src"/{src,tools,prelude,table.tsv,antt-project.json} "$dst/"
for change in docs/frontier/rfc02/round-1227/missing-rules/changes/*.patch; do
    patch --quiet --directory="$dst" --strip=1 < "$change"
    if [[ ${change##*/} == "$last"-* ]]; then break; fi
done
cmp "$src/src/State.antt" "$dst/src/State.antt"
(cd "$dst" && timeout 115s "${ANTT:-$HOME/.local/share/rattle-toolchains/3237c149/antt}" check --no-cache -j 2 --process-memory 4GiB src)
