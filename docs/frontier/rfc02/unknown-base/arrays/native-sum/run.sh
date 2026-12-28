#!/usr/bin/env bash
# The machine code that Julia makes for sum(A) of a Vector{Float64} at -O2 stays within the allowed orders of ../float-sum. Everything
# is written in a new folder under $WORK, or where mktemp puts it.
#
#     arrays/native-sum/run.sh [--warm] [--keep] [--mistakes] [--captured]
#
# --warm uses AnTT's cache, --keep leaves the folder, --mistakes then makes five mistakes and has AnTT refuse each. --captured takes the
# listings in captured/ as they are: for a processor that isn't the one they come from. Then nothing is read or compared here.
set -euo pipefail
mistakes=no captured=no mode=(--no-cache) keep=no
for option do
  case "$option" in
    --warm) mode=() ;;
    --keep) keep=yes ;;
    --mistakes) mistakes=yes ;;
    --captured) captured=yes ;;
    *) echo "usage: $0 [--warm] [--keep] [--mistakes] [--captured]" >&2; exit 2 ;;
  esac
done
here=$(cd "$(dirname "$0")" && pwd)
export OPENBLAS_NUM_THREADS=1 JULIA_NUM_GC_THREADS=1
: "${JULIA:?Set JULIA to the julia of 1.14.0-rc1}"
if [[ $captured == no ]]; then
  cpu=$("$JULIA" --startup-file=no -e 'print(Sys.CPU_NAME)')
  [[ $cpu == znver3 ]] || { echo "This processor is $cpu, and captured/native comes from a znver3. Use --captured." >&2; exit 2; }
fi

# The modules of ../float-sum, with its own check. It says where it leaves them.
below=$("$here/../float-sum/run.sh" --warm --keep) || { tail -n 5 <<< "$below"; exit 1; }
echo "$below"
dir=$(sed -n 's/^Kept in //p' <<< "$below")
[[ $keep == yes ]] || trap 'rm -rf -- "$dir"' EXIT
cd "$dir/openbase"
check() { nice -n 19 "$ANTT" check -j 2 --step-limit 400000000 --memory-limit 3GiB --process-memory 4GiB "$@"; }

if [[ $captured == yes ]]; then
  cp -R "$here/captured/x86-64" "$here/captured/native" "$dir/"
else
  for cpu in x86-64 native; do
    julia=(nice -n 19 "$JULIA" -O2 --startup-file=no --threads=1 -C "$cpu")
    printf '\n-O2 -C %s\n' "$cpu"
    for caller in plain mixed; do "${julia[@]}" "$here/capture/caller.jl" "$caller"; done
    "${julia[@]}" "$here/capture/test.jl" "$dir/$cpu" "$here/captured/$cpu"
  done
fi
for f in "$here"/{,meaning/,proof/}*.antt; do
  [[ ! -e src/$(basename "$f") ]] || { echo "$f has the name of another module" >&2; exit 1; }
  cp "$f" src/
done
bun "$here/capture/decode.ts" "$dir" src/Live.antt
cmp src/Live.antt "$here/captured/Live.antt"
[[ $captured == yes ]] || bun "$here/capture/compare.ts" "$dir" src/Match.antt
for f in src/*.antt; do [[ $f == src/Lib.antt ]] || printf 'pub mod %s\n' "$(basename "$f" .antt)"; done > src/Lib.antt
check "${mode[@]}" src > "$dir/check" 2>&1 || { grep -m 10 -E ':[0-9]+:' "$dir/check" | cut -c1-190; tail -3 "$dir/check"; exit 1; }
tail -1 "$dir/check"
if [[ $mistakes == yes ]]; then
  source "$here/../calls/mistake.sh"
  mistake 'an addition of a short length reads the word behind the right one' Intel \
    'xf20f584108 s = addsd s (s.rcx + 1)' 'xf20f584108 s = addsd s (s.rcx + 2)' Short checks
  mistake 'the table leaves out one addition of the vector loop' Live 'I.x660f58ca, ' '' Packed loads
  mistake 'the last addition of a cut forgets the left half' Intel \
    'xf20f5845d0 s = scalar s (plus s.v.0.0 s.spill)' 'xf20f5845d0 s = scalar s s.v.0.0' Calls join
  mistake 'the tree of a block has height 259, not 260' Height 'cap baseline = 260' 'cap baseline = 259' Paths beginB
  mistake 'the tree for 1,025 numbers has height 133, not 134' Cliffs \
    'by_run baseline 1024 300 134 refl refl' 'by_run baseline 1024 300 133 refl refl' Cliffs split_plain
fi
