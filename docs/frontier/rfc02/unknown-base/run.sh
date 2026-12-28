#!/usr/bin/env bash
# Export the images, let AnTT print the small program for `checked_abs`, and check every proof from an empty cache.
# Everything is written in a new folder under $WORK, or where mktemp puts it.
#
#     ./run.sh [--warm] [--keep] [--print]
#
# --warm uses AnTT's cache, --keep leaves the folder, --print stops after printing the small program.
set -euo pipefail
keep=no print=no mode=(--no-cache)
for option do
  case "$option" in
    --warm) mode=() ;;
    --keep) keep=yes ;;
    --print) print=yes ;;
    *) echo "usage: $0 [--warm] [--keep] [--print]" >&2; exit 2 ;;
  esac
done
source "$(dirname "$0")/prepare.sh"
here=$PWD
cp src/*.antt draw/src/*.antt "$dir/openbase/src/"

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
