#!/bin/bash
# Compare the same two documentation inputs with and without a saved value.
set -eu
out="$EVAL_WORK/round2"
printf 'logrange(10, 4000, length=3)\n\001\nans[2] ≈ sqrt(10 * 4000)\n' > "$out/history.in"
sed '1s/^/r = /;s/ans\[/r[/' "$out/history.in" > "$out/saved.in"
for input in history saved; do
    nice -n 19 timeout 45 docs/frontier/rfc02/round-1227/regex/rc2.ts -C x86-64 \
        docs/frontier/rfc02/yardstick/show_inputs.jl "$out/$input.in"
done
