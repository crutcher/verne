# Which calls survived the next definition?

[corpus.jl](corpus.jl) runs the local [fixtures](../../../../tests/conformance/run) on Julia
1.14.0-rc2. From the repository root with `EVAL_WORK` set to a scratch directory,
use `nice -n 19 julia -O1 --startup-file=no --threads=1 docs/frontier/rfc02/world-reuse/corpus.jl --details`.
The script checks the reviewed sources' checksum before evaluating them.

I expected most edits to leave the recorded answers alone. A single changed
replay of an accepted call would refute the check on this sample.

| Which calls and when checked | Compared | Valid, same | Refused, changed | Refused, same | Valid, changed |
|---|---:|---:|---:|---:|---:|
| Next defining statement | 7,838 | 7,836 | 2 | 0 | 0 |
| Next, card records a fixture method | 2,253 | 2,251 | 2 | 0 | 0 |
| Next, excluding functions.jl | 888 | 886 | 2 | 0 | 0 |
| Next, if that statement adds methods | 7,398 | 7,397 | 1 | 0 | 0 |
| Next method definition in programs with multiple method definitions | 7,438 | 7,437 | 1 | 0 | 0 |
| Final defining statement | 7,838 | 7,836 | 2 | 0 | 0 |
| All pairs of a card and a later defining statement | 51,443 | 51,440 | 3 | 0 | 0 |
| Next, using a coarser name check | 7,838 | 7,813 | 2 | 23 | 0 |

These are overlapping views. The first row covers 636 source sites in 67 files.
Recursion in [functions.jl](../../../../tests/conformance/run/functions.jl) contributes 6,950
calls. The methods-only row covers 451 sites in 39 files. It skips intervening
bindings, keeping those edits on the journal. Of the 7,838 cards, 7,467 had at
least two subsequent edits. The longest history had 15. No refused card
recovered in these fixtures. [demo.jl](demo.jl)
exercises recovery.

## Two changes explain all three disagreements with the old results

- In [const_redefine.jl](../../../../tests/conformance/run/const_redefine.jl#L32), the
  method for `c()` survived but a new binding of `a` changed 1.5 to 9.
- In [function_default_scope.jl](../../../../tests/conformance/run/function_default_scope.jl#L14),
  replacement changed `h(1)` from `(1, 5)` to `(10, 5, 10)`. The next definition
  of `p` left that answer changed. Checking only the final method names would
  give a false hit on the original card.

The name check refuses all births with a recorded fixture method's name and
checks the recorded bindings. Its 23 extra refusals were in `call_methods.jl`,
`call_method_defaults.jl` and `constructor_outer.jl`. Every concrete lookup
there kept its winner. Adding `P(x,y,z)` touched the name of `P(x)`.

## What counts

A definition is a completed top-level statement that advanced Julia's world.
This includes first declarations of globals. One statement can add several
rows. I split parser top levels at statement boundaries and kept blocks
together. Of 250 programs, 99 had multiple such statements and 57 had
multiple statements adding methods. The corpus groups a whole statement
into one commit. No eligible call began between edits within a statement.

The first pass used a fresh module per file and stopped on error. It checked
success versus failure against the `.out` files. I omitted the call-only tails
of `deep_recursion.jl` and `intrinsics.jl` to avoid deep recursion and an
out-of-range native conversion. Both follow the last definition. The second
pass traced the 99 prefixes through the last defining statement. It checked
stdout bytes, world increments and method names at each birth against the
first pass.

The tracer wraps ordinary positional source calls including operators and
nested calls. It skips signatures, assignment targets, macros, struct bodies,
keyword calls, powers and calls introduced by lowering. It does not instrument
Julia's libraries. Successful observed calls with stable operands and result,
no rejected dependency and no stdout writes got cards. Of 7,858 cards, 20
were already at the final age. There were 574 exclusions for output and
55 for mutable data. The same-age global assignment test is in the demo.

Each card fixes the evaluated callee and arguments. It records concrete method
lookups including static parameters, excluding builtins. It snapshots binding
partition and value for fixture globals referenced in lowered fixture bodies.
It inherits nested observations. Hidden calls and effects can escape this
tracer. The replay oracle is `Base.invoke_in_world` at the new age, compared
by `===`. This tests concrete returns. It gives no general guarantee about
mutation, imports, exceptions, compiled code or Verne.

[Journal.jl](Journal.jl) indexes
subscribers by question. At each of 2,504 commits the harness checks its bits
against a separate full comparison. Summed over edits, 135,450 question
occurrences gave 1,905 distinct queries. Two answers changed, each with one
subscriber. These counts exclude the reference check, replay, bit-vector
copies and cost of each lookup. They do not measure elapsed time saved.

## Replacements and deletions

The first pass found 2,579 defining statements, of which 2,365 added methods.
Of 2,470 rows, 2,426 came from the 99 programs. One file, `many_methods.jl`,
contributed 2,002. Three statements in three files replaced five rows, the
two shorter arities of [h](../../../../tests/conformance/run/function_default_scope.jl#L16),
[m](../../../../tests/conformance/run/functions.jl#L25) and both constructors of
[Point](../../../../tests/conformance/run/struct_types.jl#L15). There were zero
explicit deletions.

The script walks `Core.methodtable.defs` and checks the row set against
`Base.visit`. In rc2 replacement wins by recency while the prior row's upper
world bound stays open (`src/gf.c` lines 4046–4056). For each repeated live
signature the script checks `Base._which` immediately before and after the
birth. Explicit deletion caps the row (`src/gf.c` lines 3334–3344).

## Could the reference lookup itself be stale?

[The five-line case](stale.jl) makes the same cached answer appear in a
call and in a lookup. Thus the zeros above mean agreement with replay on
this sample. As a separate check after replay, `vet` examines newly born
rows in the traced module still live at the target age. For all accepted
card and later statement pairs there were 36 applicable row comparisons
(counting repeats). The extra [test](Journal.jl)
refused none. It requires recency for identical signatures and strict
dominance otherwise. It is a conservative veto for observed rivals, with
no guarantee of completeness for Julia.
