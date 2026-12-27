# Issues to file, in order

## Two programs with different variable sharing export as the same Julia image

Run [pick with an alias](./alias/pick.jl) and [pick with a fresh
binder](./distinct/pick.jl) through the batch exporter. Both compiled
answers, the images and the one-instruction plans agree. The only surviving
disagreement is a comment. The checker never sees it.

The exporter has a table of variables. A hit in the table of enclosing
types can skip the variables inside. [The trial](./keep.jl) preserves
them on 25 calls. There is no general check that export preserves sharing
between globals, method literals and static parameters.

First record both answers as data whenever the interpreter and compiled
code disagree. Before allowing a type to reuse a term, compare its references
to variables with the references in that term. Start with the two programs
and the common outer variable in `variables.jl:28–34`. A check on the
outer binder alone misses that case.

Close when the distinct case exports distinctly or refuses with a reason,
the alias still shares, and the ordinary and reversed branches both receive
the right verdict against the lowered program. Drop this particular key if
any two terms with the same key still yield different field reads.

## Julia infers consistency for a comparison that distinguishes identical inputs

[The dynamic check](./equality.jl) tests the inferred flag on
`getfield`, `getproperty` and an unannotated helper. [Seven lines](./tiny.jl)
show how asking for optimized code can change results. The [library
client](./wire.jl) measures the effect without reading fields.

Julia already tests two type spellings equal by `==` and distinct by
`===` in rc1 `test/core.jl:485–502`. Add the same-name case with distinct
variables. Compare both branches, both compilation orders, and a control
renaming the second variable. Check both the constant comparison at
`Compiler/src/typelattice.jl:546–550` and the rule for reading immutable
fields at `Compiler/src/tfuncs.jl:2942–2965`. The first responsible
compiler step remains open.

Close when the comparison and its inferred effects agree with the
documented rule in both orders, or an explicit restriction explains
the example including the serializer. A change to the flag alone cannot
settle the branch test.

## Check the return and the last write under the same rounding choices

The rounding explorer keeps endings. The optimization experiment checks
both the return and the heap for integer calls. For an engine that allows
local rounding choices there is a further question. Can one allowed
execution give **both** observations?

Use the sign of the quadratic in `think-wild.md`. Compute it once, save
the bit in a cell and return it. Collect pairs at the leaves. Compare
against computing it twice with independent choices. If the sign can
flip, each observation alone should pass while a mismatched pair fails.
Keep the fixed processor profile as a separate control.

Stop if the engine fixes every choice or rules out independent choices
for the repeated calculations. In that case test its actual coupling
rule. A permissive model alone says nothing about native miscompilation.
