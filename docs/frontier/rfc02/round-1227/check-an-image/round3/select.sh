#!/bin/bash
# Workload fixed by source spelling and a previous count. Never consult the new reader.
set -euo pipefail
export LC_ALL=C
yard=${YARD:-/opt/verne-yardstick/corrected}
table=docs/frontier/rfc02/yardstick/table-repaired.tsv
awk '$1 ~ /^D/ && $3=="right" {print $4,$1,$2}' "$table" |
    sort -k1,1n -k2,2 |
    while read -r moves id label; do
        file="$yard/in/$id.in"
        test -s "$file"
        # Leave out likely definitions, imports and mutable setup.
        if grep -Eq '[;@$]|(^|[^=!<>])=([^=>]|$)|\b(using|import|let|for|function|struct|do|begin|while|macro|try|global|const|quote|type)\b|->' "$file"; then
            continue
        fi
        printf '%s\t%s\t%s\n' "$id" "$moves" "$label"
    done | sed -n '1,100p'
