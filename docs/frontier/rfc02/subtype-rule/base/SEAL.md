# Sampling 100 ordered questions

Run fresh.jl on 1.14.0-rc2 with the options in the driver. The seed
is 29122026. Keep 25 Base and 25 standard library generics. Exclude
both old draws. Use the earlier shuffle and positional pair rule in
DRAW.md with the indicated modules loaded. Require a canonical function
and both methods in its defining module. Per stratum, take ten pairs
by arity, then fifteen by arity and nonempty reflected intersection
among up to 64 pairs per function. Use each pair in both directions.
Keep all failures. Intersection enriches the sample and has no vote
in the judge. The indices in fresh.tsv are fixed before comparison.
