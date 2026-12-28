# Ground truth is one fresh Julia per example, independent of all image labels.
while read -r id moves label; do
    dest="$work/raw/$id"
    julia_rc "$def/../yardstick/show_inputs.jl" "$work/inputs/$id.in" >"$dest/reference" 2>"$dest/stderr"
    [[ ! -s "$dest/stderr" ]] || { echo "$id had a diagnostic"; exit 1; }
done <"$work/selected"
