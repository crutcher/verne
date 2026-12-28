# A fresh normal form per program. A partial print is not a trace.
while read -r id moves label; do
    dest="$work/raw/$id"
    echo "Reading $id ($label)"
    (cd "$dest" && timeout 110s nice -n 19 "$antt" nf --whole ${cold:-} -j 1 --step-limit 200000000000 --process-memory 2GiB src/See.antt report) >"$dest/partial" 2>"$dest/log" || {
        head -c 1000 "$dest/log"
        exit 1
    }
    mv "$dest/partial" "$dest/trace"
done
