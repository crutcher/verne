# Sampling plan before inspecting Base

Use the Julia 1.14.0-rc2 system image, startup disabled, one thread,
no packages loaded by the sampler. The population is positional method
signatures for named functions in Base. Walk Base's own bindings with
`names(Base, all=true, imported=false)`. Skip undefined, deprecated,
generated (#) and macro (@) names. Require a Function, its canonical
name and Base as its parent module. Keep the entries in `methods(f)`
defined by Base itself. Use the stored method signatures, including the
common callable slot. Exclude constructors, keyword dispatch wrappers,
other modules and anonymous functions. Count the population before
choosing pairs.

Ask about competing methods of one generic. A pair must admit a common
positional argument count according to nargs and isva. Keep both
directions. This is the inclusion question, only one part of deciding
which method runs. It is not a frequency sample of live calls.

Sort eligible functions by spelling and shuffle using a 32-bit
xorshift (13,17,5), seed 27122027. Swap each slot in descending order with one of the remaining slots. Use the
unsigned state modulo the remaining length. Use that stream throughout.
Number methods by the order of methods(f), starting at 1. For each
function visited, enumerate unordered arity-compatible pairs in
lexicographic index order and shuffle them the same way.

1. Take the first pair of each of the first 40 functions. This keeps
   disjoint alternatives in the sample.
2. From the remaining functions take the first pair among the first
   64 shuffled candidates whose Julia typeintersect is not identical
   to bottom. Skip a function if none qualifies. Stop at 80 such
   functions or exhaustion. This enriches for calls with competing
   matches. Intersection is a sampling filter only. It might itself
   be mistaken. Do not pass it to the judge.

One pair per function limits domination by large overload sets. Give
each direction equal weight. Keep all draws, including unsupported
signatures and failed translations. Record the denominator for each
group. Freeze the draws before looking at subtype answers. A separate
process asks each ordered subtype question. Do not use Julia inclusion
or intersection to license a judge decision.

## Prospective second draw

After the first 240 directions, keep the rest of the shuffled stream
unseen until the extended judge and its value list are committed.
Continue from immediately after the last visited function. Use the same
rule and counts (40 arity, then 80 overlap, both directions) on the
next functions. Do not revisit skipped names. No post-draw additions
to the witness library or coverage rules for the second score. Report
any later corrections separately. This tests reuse across generics,
not independence of types or through time.
