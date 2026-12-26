#!/usr/bin/env bash
# Run from anywhere in this checkout with Julia 1.14.0-rc1 on PATH.
# Only the input pool differs from the old draw. Keep the full shuffle
# until we have excluded old names and repeated names in draw order.
set -euo pipefail
cd "$(dirname "$0")"
sed '/^const T = /s/Char, String/Char, UInt64/' draw.jl |
  julia -O1 --startup-file=no --threads=1 - 20261227 1000000 |
  awk -F '\t' '
    FNR == NR {split($2, a, /\(/); seen[a[1]]=1; next}
    /^#/ {print; next}
    {split($2, a, /\(/)}
    n < 20 && !seen[a[1]]++ {print; ++n}
    END {if (n != 20) exit 1}
  ' earlier.txt -
