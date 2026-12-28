# Source in the staged project. Do not modify the archive or the checkout.
# Apply the binder repair to an isolated copy of the current exporter.
patchdir="$work/reexport"
tree=docs/frontier/rfc02
mkdir -p "$patchdir/$tree/definition/tools" "$patchdir/images"
patched="$patchdir/$tree/definition"
mkdir -p "$patched/../yardstick"
cp "$def/../yardstick/"{wrapped,lower}.jl "$patched/../yardstick/"
cp "$def"/tools/{setup.jl,export.jl,known.txt,toy.jl,paths.jl} "$patched/tools"
cp "$def/table.tsv" "$patched/"
cp -R "$def/src" "$def/prelude" "$patched/"
(cd "$patchdir" && git apply "$src/repairs/binders/export.patch")

regenerate_image() {
    local id=$1
    shift
    local target=$patchdir/$id
    echo "Export $id with distinct binders"
    julia_rc "$patched/../yardstick/lower.jl" --docs "$work/inputs/$id.in" "$target.jls" >"$target.out" 2>"$target.err"
    [[ ! -s "$target.err" ]]
    sed "s|@PATH@|\"$target.jls\"|g; s|@DOCS@|true|g" "$patched/../yardstick/wrapped.jl" >"$target.jl"
    julia_rc "$patched/tools/export.jl" --batch "$target.jl" "$patchdir/images" "$@" >"$target.log" 2>"$target.stderr" || {
        head -c 720 "$target.stderr"
        exit 1
    }
    [[ ! -s "$target.stderr" ]]
    grep -Fq '0 programs left out' "$target.log"
    test -s "$patchdir/images/${id}Image.antt"
}

repairs=(D0988 D0084 D0965 D0987 D0080)
echo 'Expect a synthetic driver and alias in a fresh export of D0988.'
regenerate_image D0988
before="$patchdir/with-driver"
mkdir -p "$before"
mv "$patchdir/images/D0988Image.antt" "$before/"
grep -q '^-- detours()' "$before/D0988Image.antt"
grep -Fq 'Main.Export.Toy.P' "$before/D0988Image.antt"
for patch in start/start lowering/{01-name,02-once,03-edition,04-warnings} streams/streams detours/scope isolated/isolate; do
    (cd "$patchdir" && git apply "$src/repairs/$patch.patch")
done
echo 'Expect one discovery and a separate native call. Reject a difference or a leaked driver.'
for id in "${repairs[@]}"; do
    regenerate_image "$id" --isolated
    grep -Fq 'One discovery. A fresh Julia matched' "$patchdir/images/${id}Image.antt"
    if grep -Eq 'detours|Main\.Export\.Toy\.P\b' "$patchdir/images/${id}Image.antt"; then
        echo "Driver leaked into $id"
        exit 1
    fi
done
