# Method calls for the six issues

From this directory run `nice -n 19 sh run.sh`. Set `JULIA` to rc2.
To include 1.10.11, set `JULIA110` to its executable. See the
[main page](../) for the full run.

In `probe.jl`, each `probe` names two tuple types, two independent
functions and one argument list. Read `inclusion` as left to right, then
right to left. The two `isa` results test the tuple as a value. The two
`calls` use its elements as arguments. This distinction matters for #1140.
Separate functions avoid accidental replacement of one method by another.
For #3503 the competing tuple methods each take one argument so that the
whole union can appear in a single method. The other calls use separate
arguments. `call.jl` records a dispatch failure only for a `MethodError`
naming the tested function. It recognises ambiguity from the error text.

For #2819, `overlap.jl` starts afresh for each definition order. It tests
the first pair in the issue. It also asks if the two intersections cover
a shared two-argument call. In the same two orders `other.jl` compares
the remaining three pairs with their separate calls and tests whether
their intersection is empty. For #3173, `identity.jl` checks a compiled
branch and repeats it under `--compile=min`. The scripts record outcomes.
Agreement on the examples cannot prove inclusion or equality.

## What changes across builds?

The columns link to the complete runs. D means `Tuple{T,T} where T`.

| Question | [1.14.0-rc2](../results/rulings.txt) | [1.10.11](../results/rulings-1.10.txt) |
|---|---|---|
| #1140. Do two `Type{X}` slots lie below D? | yes | yes |
| #1140. What does the diagonal method return on X and Y through typed references? | `Type{X}` | `DataType` |
| #2886. Which method admits `(1,"a")`? | lower bound only | lower bound only |
| #2285. Does the prefix signature lie below the repeated one with matching Real bounds? | yes | no |
| #2285. Prepend `Ref{Z}` to both and drop the right Real bound | yes | no |
| #3503. How many of the two forward inclusions hold according to the build? | zero | zero |
| #2819. What does intersection keep? | nothing | nothing |
| #2819. Which method runs on `(Any,Any)`? | last defined | type arguments |
| #3173. Does the second field test change with `--compile=min`? | yes | yes |

For #1140 the direct call fails on both. Treating a type object
test as a single concrete type is a shortcut. It breaks transitivity
when equal type objects have different actual types. For #2886 the
observed equality conflicts with admission. For #2285 both get
the calls right, so inclusion of the prefix would be a false positive.
The two misses at #3503 are false negatives. For #2819 the error is in
intersection. For #3173 it concerns identity and access to fields.
