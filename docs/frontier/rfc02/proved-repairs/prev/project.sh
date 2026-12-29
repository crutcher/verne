# Supply both manifests, including in a checkout with no local project files.
mounts="\"std\": \"$rattle/antt/lib\", \"native\": \"$rattle/antt/lib/native\", \"text\": \"$rattle/antt/lib/native-text\", \"RattleIeee\": \"$rattle/rattle/logic/semantics/ieee\", \"RattleIntegers\": \"$rattle/rattle/logic/semantics/integers\""
cat > "$DEFINITION/antt-project.json" <<JSON
{"name": "julia", "mounts": {$mounts}, "native-extensions": ["nat", "char", "string"]}
JSON
cat > antt-project.json <<JSON
{"name": "prev", "mounts": {"julia": "$DEFINITION", $mounts}, "native-extensions": ["nat", "char", "string"]}
JSON
for module in Common Local Reads; do
    sed 's/unknown\.ProgramsImage/prev.Previous/g; s/from unknown\./from prev./g' \
        "$doc/unknown-inputs/src/$module.antt" > "src/$module.antt"
done
cp "$doc/unknown-base/src/Save.antt" src/
sed 's/from openbase\./from prev./' "$here/../next/src/Replay.antt" > src/Replay.antt
