# Sourced by run.sh. The sandbox contains only the pinned definition,
# the proof, the observer, and the generated data to check.
lib=${RATTLE:-$HOME/src/crutcher/rattle}
checker=${ANTT:-$HOME/.local/share/rattle-toolchains/3237c149/antt}
mounts="\"std\": \"$lib/antt/lib\", \"native\": \"$lib/antt/lib/native\", \"text\": \"$lib/antt/lib/native-text\", \"RattleIeee\": \"$lib/rattle/logic/semantics/ieee\", \"RattleIntegers\": \"$lib/rattle/logic/semantics/integers\""
cat > "$def/antt-project.json" <<JSON
{"name":"julia","mounts":{$mounts},"native-extensions":["nat","char","string"]}
JSON
mkdir -p "$root/src"
cat > "$root/antt-project.json" <<JSON
{"name":"roster","mounts":{"julia":"$def",$mounts},"native-extensions":["nat","char","string"]}
JSON
cp "$here/"{Restore,Measure,Disjoint,CheckSlots,Kind}.antt "$root/src/"
printf 'pub mod Restore\npub mod Measure\npub mod Disjoint\npub mod CheckSlots\npub mod Kind\n' > "$root/src/Lib.antt"
