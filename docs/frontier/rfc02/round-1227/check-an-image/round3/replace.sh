# Keep both sets of image data. The reader checks the old binders before
# accepting any replacements. Always trace the exact file the proof uses.
for id in "${repairs[@]}"; do
    dest="$work/raw/$id"
    saved="$work/given/$id"
    if [[ ! -f "$saved/trace" ]]; then
        mkdir -p "$saved"
        mv "$dest/trace" "$dest/src/${id}Image.antt" "$saved/"
    fi
    cp "$patchdir/images/${id}Image.antt" "$dest/src/"
    grep "^$id" "$work/selected" | source "$src/discover.sh"
done
