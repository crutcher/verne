# Keep the variables a type binds

Prediction before exporting. In Julia two separately written
`Tuple{T,T} where T` types compare identical but their variables differ.
The old image should give them the same variable. Adding the ordered
binder identities to the type cache key should keep the difference,
even under a union. A genuine alias must keep its original variable.
If either fails or the changed image still takes the wrong branch, this
repair fails.

From the repository root, run
`nice -n 19 bash docs/frontier/rfc02/round-1227/check-an-image/round3/repairs/binders/run.sh --no-cache`.
Omit the flag for a warm check. Use the tools and scratch directory in
`docs/frontier/rfc02/round-1227/check-an-image/env.sh`. The driver makes its own copy in `EVAL_WORK` and applies
`export.patch` only there. The patch uses paths from the repository root.

`binders.jl` contains the failing branch from #3172. The five identity
comparisons in `Probe.antt` ask whether A shares a binder with its alias,
whether A and B share one, whether each union contains the original
binder, and whether the two unions share one. Then the definition runs
the false and true calls. A missing observation counts as neither result.
`fresh.jl` reads the live variables directly in a separate process.

The patch collects every binder in traversal order while finding free
variables. Types share a cache entry only when both the type and the
ordered tuple of bound variables compare identical. The tuple includes
repeats. This also covers a binder below a union or in a bound. There is
extra traversal at cache lookup for compound types.

The cold check should validate both parts of `Check.antt`. The changed
image keeps the five identity observations and returns false then true.
Both recorded answers remain true. That discrepancy is intentional here.
This repair targets the type cache. It does not repair the compiler or
decide how to record conflicting results. This is a regression check
for this program on Julia 1.14.0-rc1.
