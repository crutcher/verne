#!/usr/bin/env bash
# Same hat and order of exclusions. Keep rank in the complete shuffle.
set -euo pipefail
cd "$(dirname "$0")/../next-method"
sed '/^const T = /s/Char, String/Char, UInt64/' draw.jl |
  "${JULIA:-$HOME/.local/opt/julia-1.14.0-rc1/bin/julia}" -O1 --startup-file=no --threads=1 - 20261229 1000000 |
  awk -F '\t' '
    FILENAME != "-" {split($2, a, /\(/); seen[a[1]]=1; next}
    /^#/ {print; next}
    {split($2, a, /\(/)}
    n < 20 && !seen[a[1]]++ {print; ++n}
    END {if (n != 20) exit 1}
  ' earlier.txt lot.txt ../blind-20/lot.txt -
