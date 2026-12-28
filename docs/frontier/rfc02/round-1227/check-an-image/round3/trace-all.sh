# Each worker reads distinct, self-contained projects. Keep at most
# three single-threaded workers and wait for all of them before export.
split -d -n r/3 "$work/selected" "$work/lane"
workers=()
for lane in "$work"/lane*; do
    (source "$src/discover.sh" <"$lane") &
    workers+=($!)
done
status=0
for worker in "${workers[@]}"; do
    wait "$worker" || status=1
done
[[ "$status" == 0 ]]
