# How the judge works

Use the [driver](../check.sh) as described in the [main page](../).
The driver prints the name of a new output directory. It leaves the
data and generated proofs there.

## Inputs

[The earlier plan](DRAW.md) sampled Base twice. We revisit its second
draw in `second.tsv` and keep the earlier answers in `ledger.tsv`.
[The fresh plan](SEAL.md) adds libraries. For each pair of methods we
ask whether the first lies below the second (`ab`) and the reverse (`ba`).
Both plans use Julia's intersection to favour overlapping signatures
in part of the draw. The judge receives neither intersection results
nor Julia's subtype answers.

`shape.jl` keeps the callable slot, parameter order, scopes, bounds
and union alternatives. `extract.jl` also records direct parents with
their formal parameters. `fresh` and `wider` use the same reflected
signatures. Only `wider` has the additions listed in [the results](../results/).

## Outputs

Each draw produces `pairs.tsv`, `parents.tsv`, `values.tsv` and
`decisions.jsonl`. The last file records both trees and one of a call,
a proof candidate or a reason to stop. `results.tsv` gives the answer
beside rc2's. Pair numbers start at one in `second.tsv` or `fresh.tsv`.
For example, find `old47ab` in `src/Old.antt` under the output folder.
Decode its numbers with `old/symbols.tsv`. For `old47ba` look up the
values in `old/calls.tsv`. Each draw also produces a `comparison` file
with counts by group.

## What a no means

`judge.ts` proposes argument lists from a finite library. It tries a
starting list, single changes, common values and pairs of changes. It
tries zero, one and two extra elements. It caps the search over pairs.
Each full match starts afresh. A conflict at a single position cannot
decide a question.

`calls.jl` reconstructs both signatures on new functions. It checks
that their trees match except for the function. The new bodies return
a constant. `score.ts` requires one to run and the other to raise
`MethodError` in both orders. These counterexamples depend on Julia
matching the intended rule for the given calls. No proof checks them.

## What a yes means

`compile.ts` sends each remaining question through `positive.ts`.
Each proof turns evidence of membership on the left into evidence of
membership on the right. AnTT checks the declared source and destination.
An unsupported translation stays open. Later, a separate process asks
rc2 about each original pair in each direction. `score.ts` checks for
changes, reports disagreements and retains the open cases.

The connection to Julia rests on inspection. A `World` interprets a code
for a complete parameter list, a length, a class of equal type objects
or a type's set of values. Give every actual choice a code. Use
consistent codes for equal parameters. Give invalid instantiations and
non-types empty sets. Require well-formed choices on the right. Read
`w.has` as actual membership. For repeated variables `w.denote` must give
the type of the code so that `Final` enforces a concrete type. Interpret
bounds as inclusion. The generated premises describe parent types, top
membership, the empty tuple and types that admit no proper inhabited
subtype. Inspect each theorem for the facts it uses. We trust reflection,
names, declarations, equality classes, the choice of restrictions and
the existence of this interpretation.

The generator may enlarge the left by forgetting a repetition test.
It may narrow the right by demanding a concrete type even on short
branches. A mandatory repeated direct slot retains its test on the
left. Invariant parameters remove that test. `Bind` keeps one choice
across the slots of its body. Local variables inside parameters use
depth relative to that parameter. Substituting a formal parameter in a
parent never changes the actual type supplied in its place. The generator
stops on nontrivial lower bounds. The draws cannot settle that policy
choice. The generator need not find every valid proof.
