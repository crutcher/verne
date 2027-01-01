# Case 0016. An update reads its receiver too late

Issue #3668 records this error in Julia 1.14.0-rc2.

```julia
a[(println("index"); 1)] += 2
```

With no binding for `a`, rc2 prints `index` before the undefined name
stops the expression. Replacing `a` with `identity(a)` suppresses the print.

## Why it qualifies

JuliaLowering's `expand_update_operator` skips saving a bare name when
removing argument side effects. That moves its read past the evaluation
of the indices. It can even make the setter write to a different object
if the right operand rebinds the receiver. The same mistake affects
field updates. The rule is left-to-right evaluation, as in case 0015.

## What Verne does

Save the receiver and indices in source order. Read the old value, evaluate
the right operand and call the setter with the saved operands. In the
example the undefined name stops execution before any output. Compare
`tests/conformance/run/setindex_update_reads_index_first.jl` with rc2
and with the patched Julia. Retire the difference when Julia agrees.

In `tests/conformance/run/mixed_assignment_order.jl`, the right operand
of `a.data += (a = Cell(20); 3)` rebinds `a`. The old cell gets 13 and
the new one keeps 20. Stock rc2 leaves 10 in the old cell and writes 13
to the new one. Patched Julia and Verne both print `13 20`.

A splat can expose the same error even with a call for the receiver.
For `p(g)[p(s)...] += 1`, rc2 calls `p(s)` before `p(g)`. The lowering
difftest sends the original program to Verne. Its Julia oracle writes
out the indexed update, saving the receiver before the indices and
returning the updated value even when the setter returns the receiver.
