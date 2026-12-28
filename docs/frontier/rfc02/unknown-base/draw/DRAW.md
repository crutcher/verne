# Draw before inspection

Use Julia 1.14.0-rc1. Sample small public scalar operations, not all
of Base. Take exported function names of Base that are the function's
own name. Exclude abs, checked_abs, sign and checked_neg, already
used. Use which on one or two arguments of the same concrete type.
Keep non-vararg Julia methods in int.jl, intfuncs.jl, bool.jl,
checked.jl, operators.jl, number.jl or promotion.jl with at most 24
lowered statements. Skip lookup failures. Do not inspect bodies or
run the functions to select them.

Use strata in order (Int64, 3), (Int64 pair, 4), (Bool, 1), (Bool
pair, 2). Sort each by name as text. Shuffle each using one continuing
Random.Xoshiro(37). Take the first unused methods, skipping duplicate
Method objects across the draw. If a stratum runs short, fill at the
end in the same shuffled order from the other strata. No replacements
for any failed exports, checks, unsupported results or timeouts.
