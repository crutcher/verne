# Sourced by run.sh after loading export.sh.
mapfile -t ids < <(cd "$archive/corrected/images" && printf '%s\n' *Image.antt |
    sed -e 's/Image.antt$//' -e '/^C105$/d' | LC_ALL=C sort)
[[ ${#ids[@]} == 1163 ]]
: > "$root/seen.txt"
: > "$root/draw.tsv"
for ((b=0; b<10; b++)); do
    lo=$((b*1163/10))
    span=$(((b+1)*1163/10-lo))
    need=10
    for ((i=0; i<span; i++)); do
        id=${ids[lo+(span/2+i)%span]}
        if ! [[ -f $root/$id/pool.jls ]]; then
            if ! export_image "$id" > "$root/$id.log" 2>&1; then
                printf '%s\t%s\tfailed\n' "$b" "$id" >> "$root/draw.tsv"
                continue
            fi
        fi
        n=$(cd "$root/$id" && julia1 "$here/pick.jl" "$root/seen.txt" "$need")
        printf '%s\t%s\t%s\n' "$b" "$id" "$n" | tee -a "$root/draw.tsv"
        need=$((need-n))
        if ((need==0)); then break; fi
    done
    ((need==0)) || exit 1
done
