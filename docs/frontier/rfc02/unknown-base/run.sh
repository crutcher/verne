#!/usr/bin/env bash
# Export the images, let AnTT print the small program for `checked_abs`, and check every proof from an empty cache.
# Everything is written in a new folder under $WORK, or where mktemp puts it.
#
#     ./run.sh [--warm] [--keep] [--print]
#
# --warm uses AnTT's cache, --keep leaves the folder, --print stops after printing the small program.
set -euo pipefail
: "${RATTLE:?Set RATTLE to the checkout of Rattle}"
: "${ANTT:?Set ANTT to the proof checker, antt}"
: "${JULIA:?Set JULIA to the julia of 1.14.0-rc1}"
keep=no print=no mode=(--no-cache)
for option do
  case "$option" in
    --warm) mode=() ;;
    --keep) keep=yes ;;
    --print) print=yes ;;
    *) echo "usage: $0 [--warm] [--keep] [--print]" >&2; exit 2 ;;
  esac
done
RATTLE=$(cd "$RATTLE" && pwd)
cd "$(dirname "$0")"
here=$PWD
julia=("$JULIA" -O1 --startup-file=no --threads=1,0 -C x86-64)
[[ $("${julia[@]}" -e 'print(VERSION)') == 1.14.0-rc1 ]] || { echo "JULIA has to be 1.14.0-rc1" >&2; exit 2; }
if [[ -n ${WORK:-} ]]; then mkdir -p "$WORK"; dir=$(mktemp -d "$(realpath "$WORK")/unknown-base.XXXXXXXX"); else dir=$(mktemp -d); fi
if [[ $keep == yes ]]; then echo "Kept in $dir"; else trap 'rm -rf -- "$dir"' EXIT; fi

project() {
  printf '{"name":"%s","mounts":{%s"std":"%s","native":"%s/native","text":"%s/native-text","RattleIeee":"%s/ieee","RattleIntegers":"%s/integers"},"native-extensions":["nat","char","string"]}\n' \
    "$1" "$3" "$RATTLE/antt/lib" "$RATTLE/antt/lib" "$RATTLE/antt/lib" "$RATTLE/rattle/logic/semantics" "$RATTLE/rattle/logic/semantics" > "$2/antt-project.json"
}
export DEFINITION=$dir/definition
cp -R ../definition "$DEFINITION"
mkdir "$dir/openbase"
cp -R src "$dir/openbase/src"
cp draw/src/*.antt "$dir/openbase/src/"
project julia "$DEFINITION" ''
project openbase "$dir/openbase" "\"julia\":\"$DEFINITION\","

nice -n 19 "${julia[@]}" image.jl "$dir/openbase/src" first
nice -n 19 "${julia[@]}" image.jl "$dir/openbase/src" second
# The draw is made again, and has to be the one that was committed. Then its images, and its comparisons with Julia.
nice -n 19 "${julia[@]}" draw/trials.jl "$dir/openbase/src/DrawTrials.antt" "$dir/draw.txt"
cmp draw/draw.txt "$dir/draw.txt"
nice -n 19 "${julia[@]}" draw/export.jl "$dir/openbase/src/Sample.antt"
nice -n 19 "${julia[@]}" draw/digits.jl "$dir/openbase/src/Wrapper.antt"
cd "$dir/openbase"
# What AnTT prints has to be the file that is kept. The proofs are about the file, and check it again.
nice -n 19 "$ANTT" nf -j 2 --shared --process-memory 4GiB src/Export.antt packed > "$dir/printed.antt"
grep '^packed =' "$dir/printed.antt"
if [[ $print == yes ]]; then exit; fi
cmp "$here/src/Saved.antt" "$dir/printed.antt"
nice -n 19 "$ANTT" check -j 2 --process-memory 4GiB "${mode[@]}" src
