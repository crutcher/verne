# Issues to file

## Verify small Julia methods before implementing their containers

*Proved.* The generated D0617 module in [the experiment](./round3/README.md)
connects `minimum` on three Int64s to scalar Julia on the evaluator.
The proof checks the old heap and observable traffic. The control
returns changed words too.

*Read.* The plan in `docs/frontier/rfc02/round-1227/verne-and-definition/given/aims.md:8` gates the first bridge
on 40 primitives. There is no checked way here to enter the translation
inside the shipped evaluator or to commit writes back to a live caller.

*Guess.* Start with a Julia caller whose temporary vector cannot escape.
Translate the whole caller. Check the original image and the emitted
source together. Keep the original refusal on any failed check.
Drop this route if a caller can distinguish two accepted results, or if
the scalar interface costs as much to implement as the container.

## Test spare capacity before equating arrays by their contents

*Ran.* [capacity.jl](./round3/capacity.jl) with Julia rc1, `-O1
--startup-file=no --threads=1`. Both inputs start at `[1]`. Both end at
`[2]`. The function returns 1 on the first and 2 on the second.

```julia
function before_growth(a)
    b = reshape(a, (1,))
    sizehint!(a, 2; shrink=false)
    a[1] = 2
    b[1]
end
```

The second vector had space for two elements before the call.
*Read.* In rc1, `base/array.jl:391–399,1171–1208` and
`base/reshapedarray.jl:22–32` explain why a view can keep the old
storage. A test that only compares the final input words misses it.

*Guess.* Add both layouts and a caller that holds the alias to the
array conformance suite. Require backing identity, offset and capacity
at entry, or prove they are irrelevant. Close when the two outcomes
are reproduced or the unsupported layout is refused.

## Put a branch reader between the definition and its proof generator

*Ran.* The normal form for an unknown three-word minimum exceeded a
megabyte. Reading Boolean answers before their use gave two small
comparisons on its first path. [Cuts](./round3/Cuts.antt) uses
the same step observers as `unknown-inputs/src/Reads.antt:19–31,75–107`.

*Guess.* Expose a typed query for the first unresolved test and its two
successors. Share a proof of the prefix. Today the reader parses printed
terms and repeats work for each path. Start with binary search and double
the input length. Stop if the number of checked states still grows like
the expanded tree, or a successor needs an unchecked rewrite.
