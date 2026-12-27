# Human-readable cross-index. Join only the display strings here.
# Each cell indexes the tickets local to this column's image.
files=()
while read -r id size file; do
    files+=("$work/$id.tsv")
done <"$work/selected"
awk -F '\t' '
    FNR == 1 {
        id = FILENAME
        sub(/^.*\//,"",id)
        sub(/\.tsv$/,"",id)
        ids[++n] = id
        next
    }
    {
        q = $7
        if (!(q in seen)) { seen[q] = 1; queries[++m] = q }
        sep = (cell[q,id] == "" ? "" : ",")
        cell[q,id] = cell[q,id] sep $1 "@" $4 "x" $3
    }
    END {
        printf "Julia dispatch tuple"
        for (j=1; j<=n; j++) printf "\t%s",ids[j]
        printf "\n"
        for (i=1; i<=m; i++) {
            q = queries[i]
            printf "%s",q
            for (j=1; j<=n; j++) {
                s = cell[q,ids[j]]
                printf "\t%s",(s=="" ? "-" : s)
            }
            printf "\n"
        }
    }
' "${files[@]}" >"$work/calls.tsv"

# These are different types and different scripts. Equal ticket data is
# useful evidence against using that data to identify the environment.
for id in C136 C137; do
    sed -n '/^abbrev all /,/^$/p' "$work/src/Proof$id.antt" >"$work/$id.rows"
    [[ -s "$work/$id.rows" ]]
done
cmp "$work/C136.rows" "$work/C137.rows"
echo 'The C136 and C137 numeric ticket lists coincide.'
