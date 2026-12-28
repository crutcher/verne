# Source from run.sh. Use the actual isolated export as the proof input.
rattle=${RATTLE:-/opt/rattle}
lib=$rattle/antt/lib
logic=$rattle/rattle/logic/semantics
mkdir "$work/src"
cat > "$work/antt-project.json" <<JSON
{"name":"own","mounts":{"julia":"$def","std":"$lib","native":"$lib/native","text":"$lib/native-text","RattleIeee":"$logic/ieee","RattleIntegers":"$logic/integers"},"native-extensions":["nat","char","string"]}
JSON
cp "$img" "$here/Counter.antt" "$work/src/"
printf 'pub mod Counter\npub mod HiddenImage\n' > "$work/src/Lib.antt"
echo 'Expect the literal cell to start at zero, finish at one and agree with the returned one. Reject any host request.'
(cd "$work" && timeout 105s nice -n 19 "$antt" check -j 1 --process-memory 1500MiB ${1:-} src) > "$work/proof.log" 2>&1 || {
    head -c 980 "$work/proof.log"
    exit 1
}
grep '^src/Counter.antt:' "$work/proof.log" | cut -c1-128
