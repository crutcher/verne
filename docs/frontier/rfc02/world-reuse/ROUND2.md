# Recording and checking a call

A reader can reuse a proof after a change, even if an intervening answer
was wrong for that proof. Register its questions at the first call. For
every edit, publish whether the answers now fit. A reader checks the chain
and the two endpoints. A gap or a failed test means use the slow path.

The distinction between asking again and checking the answer matters.
On Julia 1.14.0-rc2 a [discarded call](stale.jl)
can change a later ambiguity into the old answer. Even a repeat of
`Base._which` can return that old answer. The reader depends on the writer.

## Run

Use the [same prerequisites and translation as before](README.md#reproduce).
The local Git object `8eee8cf05d0f7351b00161dd031d958fd576e51e` supplies
the eight loop-by-result modules. The driver uses Git objects so it works
without the other working tree. Run from the repository root.

```sh
study=docs/frontier/rfc02/world-reuse
nice -n 19 bun "$study/round2.ts" --cold
nice -n 19 "$JULIA" -O1 --startup-file=no --threads=1 "$study/demo.jl"
```

Set `JULIA` to Julia 1.14.0-rc2.
For the five-line case run `julia stale.jl` and `julia stale.jl warm`.
Cold mode prints the Base image and checks all imports with caching disabled.
For an edit use `nice -n 19 bun "$study/round2.ts" --image "$P/Bake.out"` with a previous private
project directory P. Either way, Tie.loaded checks the proposed image.

## The receipt and its writer

[Recording.first](src2/Recording.antt) returns the ordinary call transition
and a subscription. The first lookup supplies the entry and its stamp.
[Watch](src2/Watch.antt) records a Main global and argument operands,
their values, the tuple lookup and visibility window, the winning row,
its code address in a fixed prefix, packed arguments and static slots.
It checks the builtin and seal paths, tuple bounds and well-formedness,
and the evaluator's coverage test. A missing answer or unsupported
[value comparison](src2/Values.antt) cannot give a positive initial bit.

[Journal.criterion](src2/Journal.antt) applies to a single writer's complete
history. Each note has a predecessor, frame age, kind and new answer.
The serial advances even if the age does not. Reading one column takes
one step per new note, independent of program size. The writer can be
expensive. It rechecks the questions on the supplied frame at each change,
including a change of operands or process relevant to the proof. It must
publish the matching tip. Equal serials and ages cannot authenticate a
branch. [Histories.fork](src2/Histories.antt) shows the collision.

[Recording.original and later](src2/Recording.antt) give equality to
EvalIr.s_call_with at registration and after arbitrary written edits.
On a hit, [Ordinary](src2/Ordinary.antt) recovers Operands.Site and
Selection.Selected, interns the tuple in the current store and enters
the method with the current statics. On a refusal it calls the evaluator.
This proves entry including its residual machine. Returning a cached
result also needs the effects and child proof in Ordinary.transport.
[Trial](src2/Trial.antt) exercises both tuple states. [Nested](src2/Nested.antt)
installs a method inside a callee. The old frame and the next top level
see different answers.

## A whole loop

[Questions](src2/Questions.antt) and [Reuse](src2/Reuse.antt) use four bits.
Three compare the global answers for `>`, `+` and `-`. One checks the
comparison dispatch before and after tuple interning, including row and
body 127, a closed signature, coverage and a stable warm tuple store.
The fixed seals settle the internal `<`. [Chosen](src2/Chosen.antt) and
[Paths](src2/Paths.antt) establish the nine and eleven turns once, for
arbitrary worlds satisfying those checks. Reuse.paths gives Sum.Comparison
and Sum.Body. Reuse.route still requires Shape to recognize the exact
machine, stack, context, accumulator range and site. The construction fixes
the program prefix and seals, an empty trace and no stored override bodies.

[Sequence](src2/Sequence.antt) keeps the actual process returned by a slow
sum. It declares and installs `unrelated(x::Int64) = 42`. [Later.machine](src2/Later.antt)
checks the four entry turns and uses the card at the loop. The whole call
equals EvalIr.s_eval_ir_in at every input and budget, including the final
process. [Resume](src2/Resume.antt) uses the same bits twice across a pause.
Installing `Base.:>(x::Int64, y::Int64) = false` instead breaks the edge.
The sum at 1 goes from 1 to 0 and back to 1 on retirement.

## A cheaper writer for one dispatch question

[Blockers](src2/Blockers.antt) counts rows that could prevent a particular
winner. Charge even the winner's own slot if it changed or lost applicability.
Require conclusive applicability and a strict win over each applicable rival
using closed signatures. [Tally.keep](src2/Tally.antt) subtracts the old
contribution and adds the new one on a slot rewrite. It also handles births
and age steps. Zero gives the row and dispatch without a final lookup. This
requires fixed type stores, declarations and key, the initial winner slot
and unchanged visibility in untouched slots. It is a separate sufficient
test. The four-bit writer above can always ask the evaluator again.

[Replace](src2/Replace.antt) defines the same signature twice. Retirement
edits the inclusive last world in place because the IR lacks delete_method.
[Saved](src2/Saved.antt) follows blocker counts 0, 1, 0 on the sum. It also
shows why copying a new row across stores is unsound. Changing the order
of first call and definition swaps handles 280 and 281 at equal age and
length. Replaying the birth against the wrong store accepts row 127.
Both real dispatches choose 167.

## Julia prototype

[Journal.jl](Journal.jl) is a separate single-writer implementation. In
[demo.jl](demo.jl), capture queries, subscribe at the current root, call
`commit!` at each change and pass the resulting suffix and current root to
`accepts`. A query is a concrete call type or a GlobalRef. The registry
checks each distinct question once per edit and visits subscribers of
changed answers. It copies a bit vector per edit and retains all columns.
Keep receipts, notes and roots private. Root object identity rejects forks.

[The fixture counts](corpus.md) use Julia's internal
lookup routines. The extra `guarded` check vetoes a contested winner when
given live rival rows. [Ambiguity](src2/Ambiguity.antt) checks the matching
Verne IR in both orders. Neither the Julia tracer nor its veto is verified.
