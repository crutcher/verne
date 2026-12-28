# Source from run.sh with an empty project directory.
yard=${YARD:-/opt/verne-yardstick/corrected}
rattle=${RATTLE:-/opt/rattle}
lib=$rattle/antt/lib
logic=$rattle/rattle/logic/semantics
bash "$src/select.sh" >"$work/selected"
cmp "$src/sample.tsv" "$work/selected"
mkdir -p "$work"/{raw,proof,inputs}
cat >"$work/antt-project.json" <<JSON
{"name":"own","mounts":{"julia":"$def","std":"$lib","native":"$lib/native","text":"$lib/native-text","RattleIeee":"$logic/ieee","RattleIntegers":"$logic/integers"},"native-extensions":["nat","char","string"]}
JSON
while read -r id moves label; do
    dest="$work/raw/$id"
    mkdir -p "$dest/src"
    cp "$work/antt-project.json" "$dest/"
    cp "$yard/in/$id.in" "$work/inputs/"
    cp "$src/Trace.antt" "$yard/images/${id}Image.antt" "$dest/src/"
    printf 'pub mod Trace\npub mod %sImage\npub mod See\n' "$id" > "$dest/src/Lib.antt"
    cat > "$dest/src/See.antt" <<ANTT
from std.List use [], ◌∷◌
from julia.Choice use ours
from julia.State use Val, struct, empty
use julia.Known as K
from own.Trace use observe, Log
from own.${id}Image use image, calls
abbrev pub root : Val
root = elim calls [ c ∷ [] ↦ c.0 | _ ↦ struct K.Nothing empty ]
abbrev pub report : Log
report = observe ours image root
ANTT
done < "$work/selected"
