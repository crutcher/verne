#!/usr/bin/env bash
# Each reduction checks a complete return from Base.show to its caller.
set -euo pipefail
xs=""
for ((n = 1; n <= 21; n++)); do
    xs="b$n ∷ $xs"
    list="(${xs}[])"
    echo "emit $list lo hi = λ r x. ap (after r x $list) (same_self (raw $list))"
done
echo "emit (${xs}b22 ∷ more) lo hi = absurd omega"
