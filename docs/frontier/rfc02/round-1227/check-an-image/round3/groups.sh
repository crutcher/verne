# Separate groups keep the peak memory independent of the corpus size.
export src work antt cold
mkdir -p "$work/group_lists"
split -d -l 8 "$work/selected" "$work/group_lists/batch"
for group in "$work"/group_lists/batch*; do
    mapfile -t batch_ids < <(cut -f1 "$group")
    bash "$src/group.sh" "$(basename "$group")" "${batch_ids[@]}" || return 1
done
awk -v replacements="${repairs[*]}" -f "$src/results.awk" \
    "$work"/{selected,counts.tsv,answers.tsv,held.tsv,links.tsv} > "$work/results.tsv"
[[ $(wc -l < "$work/results.tsv") == 101 ]]
