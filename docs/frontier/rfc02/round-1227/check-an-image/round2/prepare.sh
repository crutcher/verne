# Run from the root after sourcing docs/frontier/rfc02/round-1227/check-an-image/env.sh. Set work to an empty scratch folder.
src=$own/round2
yard=${YARD:-/opt/verne-yardstick/corrected}
mkdir -p "$work/src"
rattle=${RATTLE:-/opt/rattle}
lib=$rattle/antt/lib
logic=$rattle/rattle/logic/semantics
cat >"$work/antt-project.json" <<JSON
{"name":"own","mounts":{"julia":"$def","std":"$lib","native":"$lib/native","text":"$lib/native-text","RattleIeee":"$logic/ieee","RattleIntegers":"$logic/integers"},"native-extensions":["nat","char","string"]}
JSON
bash "$src/select.sh" >"$work/selected"
[[ $(wc -l <"$work/selected") == 5 ]]
cp "$src/Trace.antt" "$src/World.antt" "$src/Order.antt" "$work/src/"
printf "pub mod Trace\npub mod World\npub mod Order\n" >"$work/src/Lib.antt"
while read -r id size file; do
    cp "$yard/images/${id}Image.antt" "$work/src/"
    printf 'pub mod %sImage\npub mod See%s\n' "$id" "$id" >>"$work/src/Lib.antt"
    cat >"$work/src/See$id.antt" <<ANTT
from std.List use [], ◌∷◌
from julia.Choice use ours
from julia.State use Val, struct, empty
use julia.Known as K
from own.Trace use observe, Log
from own.${id}Image use image, throws
abbrev pub root : Val
root = elim throws [ c ∷ [] ↦ c.0 | _ ↦ struct K.Nothing empty ]
abbrev pub report : Log
report = observe ours image root
ANTT
done <"$work/selected"
