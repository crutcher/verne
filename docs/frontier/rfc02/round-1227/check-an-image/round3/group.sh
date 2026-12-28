# Check one small group within a single proof checker invocation.
set -euo pipefail
project="$work/groups/$1"
shift
mkdir -p "$project/src"
cp "$work/antt-project.json" "$project/"
cp "$src/World.antt" "$src/Replay.antt" "$project/src/"
printf "pub mod World\npub mod Replay\n" > "$project/src/Lib.antt"
for id in "$@"; do
    cp "$work/raw/$id/src/${id}Image.antt" "$work/proof/Proof$id.antt" "$project/src/"
    printf "pub mod %sImage\npub mod Proof%s\n" "$id" "$id" >>"$project/src/Lib.antt"
done
echo "Checking $*"
(cd "$project" && timeout 110s nice -n 19 "$antt" check -j 2 --process-memory 4GiB --step-limit 300000000000 ${cold:-} src) >"$project/check" 2>&1 || {
    grep -E 'TypeMismatch|error:|^src/Proof|ResourceLimit|^ *[0-9]+ *\|' "$project/check" | head -12 | cut -c1-185 || true
    tail -5 "$project/check" | cut -c1-190
    exit 1
}
tail -1 "$project/check"
for id in "$@"; do
    grep -q "^src/Proof$id.antt: .*declaration(s) admitted" "$project/check"
    if [[ -n "${cold:-}" ]]; then
        grep -q "^src/Proof$id.antt: .*0 rejected, 0 with holes" "$project/check"
    fi
done
