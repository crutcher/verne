#!/bin/bash
# From any directory. Large generated modules stay in EVAL_WORK.
set -euo pipefail
cd "$(dirname "$0")/../../../../.."
source docs/frontier/rfc02/round-1227/check-an-image/env.sh
work=$(mktemp -d "$work/replay.XXXXXX")
echo "Project in $work"
mkdir "$work/src"
rattle=${RATTLE:-/opt/rattle}
lib=$rattle/antt/lib
logic=$rattle/rattle/logic/semantics
cat >"$work/antt-project.json" <<JSON
{"name":"own","mounts":{"julia":"$def","std":"$lib","native":"$lib/native","text":"$lib/native-text","RattleIeee":"$logic/ieee","RattleIntegers":"$logic/integers"},"native-extensions":["nat","char","string"]}
JSON
cp "$own"/src/*.antt "$work/src/"
cp "$own/observations/Questions.antt" "$work/src/"
for module in Gate SmallImage WideImage StateImage Narrow Broad Checks Changed WorldImage Questions; do
    echo "pub mod $module"
done >"$work/src/Lib.antt"

echo 'Fresh results should be 99 and 42. Both state probes should fool the old comparison.'
julia_rc -e 'include(ARGS[1]); println((via(false), via(true))); @assert via(false) == 99 && via(true) == 42' "$own/cases/small.jl"
for c in state edge; do
    julia_rc -e 'include(ARGS[1]); x=t001(); println(ARGS[2], " fresh=", x); @assert x === true' "$own/cases/$c.jl" "$c"
    julia_rc "$own/snapshots.jl" "$def/tools/export.jl" "$c"
done
echo 'Expect the state image to record false with no disagreement left in its row.'
for c in small wide state world; do
    julia_rc "$def/tools/export.jl" --batch "$own/cases/$c.jl" "$work/src"
done
grep -F 'bits Bool 0, [], [])  -- 0 t001()' "$work/src/StateImage.antt" | grep -v 'the toy'

# Require both the wrong fallback and the missing global in the diagnostic.
# A parse error or resource limit fails.
echo 'The small image should fail the rc1 body check for pick(Int64).'
julia_rc "$own/reflect.jl" "$own/cases/small.jl" SmallImage Main.pick:Int64 >"$work/src/Challenge.antt"
echo 'pub mod Challenge' >>"$work/src/Lib.antt"
status=0
check_antt src/Challenge.antt >"$work/refusal" 2>&1 || status=$?
if [[ $status != 1 ]] || ! grep -Fq 'TypeMismatch: in `t1`' "$work/refusal" ||
    ! grep -Fq 'TypeMismatch: in `binding2`' "$work/refusal" || ! grep -Fq '`nothing_known`' "$work/refusal" ||
    ! grep -Eq 'return [(]lit [(]bits [(](S[.])?named 16 (S[.])?empty[)] 99[)][)]' "$work/refusal"; then
    head -c 1500 "$work/refusal"
    exit 1
fi
echo 'Refused the fallback body returning 99 and the missing Main.+.'
mv "$work/src/Challenge.antt" "$work/"
sed -i '/^pub mod Challenge$/d' "$work/src/Lib.antt"

echo 'Expect full coverage for both branches on the wide image and a stop on the missing branch of the small one.'
julia_rc "$own/reflect.jl" "$own/cases/small.jl" SmallImage "${narrow[@]}" >"$work/src/Narrow.antt"
julia_rc "$own/reflect.jl" "$own/cases/wide.jl" WideImage "${wide[@]}" >"$work/src/Broad.antt"
source "$own/observations/check.sh"
check_antt --no-cache src
