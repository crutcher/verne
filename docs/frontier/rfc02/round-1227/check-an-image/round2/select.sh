# Emit the five shortest silent struct scripts and verify the archived inputs.
set -euo pipefail
export LC_ALL=C
dir=tests/conformance/run
yard=${YARD:-/opt/verne-yardstick/corrected}
grep -El '^(mutable )?struct ' "$dir"/*.jl | xargs grep -EL 'print|show' |
    xargs wc -c | sort -k1,1n -k2,2 | sed -n '1,5p' |
    while read -r size file; do
        base=$(basename "$file" .jl)
        id=$(awk -v name="run/$base" '$2==name {print $1}' docs/frontier/rfc02/yardstick/table.tsv)
        cmp "$file" "$yard/in/$id.in"
        printf '%s\t%s\t%s\n' "$id" "$size" "$file"
    done
