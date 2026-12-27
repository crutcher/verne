# Produce the definition's trace, not the toy's. Refuse incomplete output.
while read -r id size file; do
    echo "Recording $id"
    (cd "$work" && timeout 110s nice -n 19 "$antt" nf --whole -j 2 --step-limit 200000000000 --process-memory 4GiB "src/See$id.antt" report) >"$work/$id.log" 2>"$work/$id.diag" || {
        head -c 1200 "$work/$id.diag"
        exit 1
    }
done <"$work/selected"
