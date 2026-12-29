# Choosing a method, and when an old answer still holds

When a Julia program calls a function, the definition (`../definition/src/Choice.antt`) looks through every method there is and picks one. An engine wants to
remember the answer. This folder proves when that is safe, for the definition's own choice of methods, `Choice.ours`.

| | What it says |
|---|---|
| `Store.choose_key` | Two sets of definitions give the same choice for a call, if types have the same parents in both and the methods that *could* match are the same, in the same order. Everything else that a program adds, constants and other functions, changes nothing |
| `Store.reuse` | An answer from before still holds after new methods were defined, if none was removed and none of the new ones could match this call. Then only the new ones need a look |
| `Buckets.hit` | For an ordinary function the methods that could match are those whose signature names this function, plus the few that leave the function open |
| `Heads`, `Arity` | Which methods can be skipped without reading their whole signature: another function's, or a wrong number of arguments (with an example where the number alone isn't enough) |
| `Cases` | Examples: a method removed and added again is refused; a parent declared later changes an old answer |
| [`Tails`](src/Tails.antt) | When agreement on every pair implies agreement on an entire tuple, for one variable with the choices below |

Run here. On a fresh checkout set `EVAL_WORK` to an existing scratch directory.

```sh
./antt.sh check --no-cache -j 1 --process-memory 3GiB src
nice -n 19 bun bench.ts            # a model of the table, unproved: 27 to 50 ns for an answer found again, its key included
```

`counts.tsv` has, for the 35 questions that `gcd(12, 18)` asks in Julia 1.14.0-rc1, how many of the 3,696 methods with an open function are left after each test: none in the end.

**What isn't here:** a program that keeps such a table. With 27,500 functions in the table a hit took 76 to 460 ns, by the state of the machine's caches. The first search for a new
question wasn't timed. That the signatures of rc1 are carried over rightly into the definition's form isn't proved.

## When can two samples settle a question about a tuple?

`Cases.deep_wins` asks which method runs on `[1]` if a fallback competes
with `deep(::Array{Int,C}) where {A,B<:A,C<:B}`. The answer includes the
three static parameters. The rank 1 fixes C, then B, then A. The old
rule saw only one bound and skipped this method (F102). The new rule
passes the rank out one binder at a time. A competing constraint on
a bound can still stop the search.

Rows 273, 275, 277 and 278 of
[the pairs](../definition/tools/flood-pairs.tsv) ask about a different
kind of repetition. For example, can every tuple of `Union{Real,Nothing}`
fit `Tuple{Vararg{Union{A,B}}} where {A,B}`? Julia 1.14.0-rc1 says yes.
But `(1, true, nothing)` belongs to the first type only. Two elements can
use A and B once each. A third one forces a repeat, which requires one
concrete type in both places.

Commit `e1afb6687` started splitting a union under `Vararg` into pairs
of representatives (`Choice.two_of_them`). In `all_below`, testing each
representative once can miss the third element. All four rows changed
from no at `09f991a52` to yes at `e1afb6687`. They already gave yes when
the table was committed at `311490ff2`. The table preserves older answers.

The definition stops on those four rows. `Cases.outside273` through
`outside278` check a concrete triple for each. The definition accepts
the triple on the left and rejects it on the right.

When two union arms both mention open variables of the signature,
`Choice.sole_slot` looks for a single free occurrence at a fixed
position. `Choice.one_choice` allows two forms.

* In `Union{AbstractArray{T,1},AbstractArray{T,2}}`, either rank pins
  T to the same parameter. The rule works for any one nominal family
  with T in the same slot. This covers the `vcat` comparison in D0607.
* In `Union{Tuple{T},T}`, every element uses T. With two elements or
  more, the diagonal rule requires one concrete T. Each element offers
  its own type or the type in one tuple slot. The rule requires an
  unbounded T with no invariant occurrence. Rows 107 and 108 now
  answer no, as in rc1. In both, `(1,(true,))` witnesses the failure.

**Why this reaches every length.** [`Tails.covered`](src/Tails.antt)
shows that `Choice.two_of_them` lists every pair of left alternatives
in at least one order, including two of the same. `Tails.from_samples`
assumes that each listed pair admits a common choice for any two
elements it represents. Each element offers X and a fixed part of X
that is strictly smaller or X itself. Take a largest X. If another
element offers X, it must start at X and so offers its part too. Thus
all elements offer that part. If earlier constraints exclude the part,
every pair with X has to agree on X itself. An empty tail adds no
constraints. For invariant parameters X is the parameter and the part
is X itself.

This proves the argument about choices. It assumes the pair tests
meet their specification. It does not prove that the full subtype
search does so. In particular, counting variables alone would fail.
With `Union{Tuple{T,Any},Tuple{Any,T}}`, take `(1,true)`,
`(true,nothing)` and `(nothing,1)`. Every pair shares a type, yet
no type occurs in all three. `Cases.pairs_fit` and
`Cases.different_slots_miss` check both facts. The open tail still
stops. Across the 402 pairs, only rows 107 and 108 changed from
the broader refusal. Unanswered questions fell from 44 to 42.
The 83 definite differences from rc1 remain.

From this folder, use Julia 1.14.0-rc1 and set ANTT to the checker.
The first two scripts check the examples in Julia. The last compares
the whole table. The AnTT command above checks the definition's answers.

```sh
julia -O1 --startup-file=no --threads=1 -C x86-64 test_tails.jl
cd ../definition/tools
julia -O1 --startup-file=no --threads=1 -C x86-64 test_bounds.jl
julia -O1 --startup-file=no --threads=1 -C x86-64 questions.jl --pairs flood-pairs.tsv
```
