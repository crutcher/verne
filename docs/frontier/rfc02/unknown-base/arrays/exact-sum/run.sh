#!/usr/bin/env bash
# Rebuild in a fresh directory. See README.md for the two Julia versions.
set -euo pipefail
mode=(--no-cache) keep=no mistakes=no captured=no times=()
for option do
  case "$option" in
    --warm) mode=() ;;
    --keep) keep=yes ;;
    --captured) captured=yes ;;
    --mistakes) mistakes=yes ;;
    --times) times=(times) ;;
    *) echo "usage: $0 [--warm] [--keep] [--mistakes] [--times] [--captured]" >&2; exit 2 ;;
  esac
done
here=$(cd "$(dirname "$0")" && pwd)
export OPENBLAS_NUM_THREADS=1 JULIA_NUM_GC_THREADS=1
if [[ $captured == no || -n ${RC2:-} ]]; then
  : "${RC2:?Set RC2 to the julia of 1.14.0-rc2}"
  [[ $(nice -n 19 "$RC2" --startup-file=no --threads=1 -e 'print(VERSION)') == 1.14.0-rc2 ]]
fi
below=$("$here/../float-sum/run.sh" --warm --keep) || { tail -5 <<< "$below"; exit 1; }
echo "$below"
dir=$(sed -n 's/^Kept in //p' <<< "$below")
[[ -n $dir && -d $dir/openbase ]] || exit 1
[[ $keep == yes ]] || trap 'rm -rf -- "$dir"' EXIT
cd "$dir/openbase"
check() { nice -n 19 "$ANTT" check -j 2 --step-limit 400000000 --memory-limit 3GiB --process-memory 4GiB "$@"; }
if [[ -n ${RC2:-} ]]; then
  DEFINITION=$dir/definition nice -n 19 "$RC2" -O1 --startup-file=no --threads=1 -C x86-64 \
    "$here/../float-sum/image.jl" > "$dir/rc2.log" 2>&1 || { tail "$dir/rc2.log"; exit 1; }
  grep '^DWorld:' "$dir/rc2.log"
else
  echo 'Checking the captured programs against the rc1 reference only'
fi
for f in "$here/../native-sum"/{proof/{Block,Commute,Foot,Padding,Spin},meaning/Trace}.antt "$here"/{,meaning/,proof/}*.antt; do
  [[ ! -e src/$(basename "$f") ]] || { echo "Duplicate $f" >&2; exit 1; }
  cp "$f" src/
done
tables() {
  local pair name
  for pair in ordered:Scalar four:Four eight:Eight entry:Entry node:Node tiled:Tile packedentry:Packed; do
    name=${pair#*:}Image.antt
    bun "$here/capture/${pair%:*}.ts" "$1" "src/$name"
    cmp "src/$name" "$here/captured/$name"
  done
  bun "$here/capture/effects.ts" "$1"
}
tables "$here/captured"
if [[ $captured == no ]]; then
  for order in direct base; do
    for cpu in x86-64 native; do
      printf '\n-O2 -C %s\n' "$cpu"
      nice -n 19 "$RC2" -O2 --startup-file=no --threads=1 -C "$cpu" \
        "$here/capture/verify.jl" "$cpu" "$dir/$order/$cpu" "$order" "${times[@]}"
    done
    tables "$dir/$order"
  done
fi
for f in src/*.antt; do [[ $f == src/Lib.antt ]] || printf 'pub mod %s\n' "$(basename "$f" .antt)"; done > src/Lib.antt
check "${mode[@]}" src > "$dir/check" 2>&1 || { grep -m 10 -E ':[0-9]+:' "$dir/check" | cut -c1-190; tail -3 "$dir/check"; exit 1; }
tail -1 "$dir/check"
if [[ $mistakes == yes ]]; then
  source "$here/../calls/mistake.sh"
  source "$here/refusals.sh"
fi
