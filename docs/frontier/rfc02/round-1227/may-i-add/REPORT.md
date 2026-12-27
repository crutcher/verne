# When does a promise survive new methods?

*Guess — proposal.* Give a caller a **conditional** promise. “On these inputs
I never throw in any world where my calls can give only these answers.”
Let packages add methods freely. The loader checks the combination before
the compiler relies on it. If no whole proof fits, run the code without
the assumption. The theorem stays true. The cached answer to “does
it apply here?” can expire. A mandatory API guarantee costs more. It must
cover every allowed extension or the loader must reject uncovered ones.

## Two safe additions can break the caller

*Ran.* Two devices share a port. The default `exclusive(x)` returns false.
Each device's module can add one method returning true for its own type.

```julia
function connect(x, y)
    if exclusive(x) && exclusive(y)
        throw(ArgumentError("both devices require the port"))
    end
    return :ok
end
```

For the same pair, Julia rc2 returned `:ok` with either addition alone.
Together they caused `ArgumentError`. Every hook just returns a Boolean.
Julia inferred `nothrow` initially and after either addition, then withdrew
it after both. Replaying the original world still gave `:ok`. Separately,
two methods *both returning 1* made a call ambiguous. It threw `MethodError`.

*Proved.* No rule of the form `L(left) && R(right)` can accept both single
additions and only safe pairs. Each test would have to accept true. The
exact rule is `!left || !right`. It combines two proofs. If the left answer
is false the second call is unreachable. If the right answer is false the
second call is safe. One proof must work in full.

## The rule for reusing a proof

*Proved* in [this model](./NOTES.md). Fix the entry states and a graph of all possible steps.
For “never throws”, a bad state records an exception escaping the caller.
For “no effect”, it records a visible action, such as writing a shared
counter, even before an infinite loop.
These are separate safety claims. Neither implies termination. The table
enables labelled steps. All other steps are fixed.
Labels pair a question with an answer. A dispatch may select a body
and static parameters, fail or be ambiguous. Nested calls ask again.

*Guess — application.* A summary used in place of a call must cover
results, errors, state changes and visible actions before divergence.
An unknown lookup must disable the optimization or admit all possibilities.

*Proved.* Choose an invariant, a set containing all entries and no bad
state. Local steps must stay inside. **Forbid a question and answer pair
if any step carrying it goes from inside to outside.** After checking the
original table, test every newly enabled pair against this same list.
Lost answers need no check. Induction on steps keeps every prefix inside,
including branches that only become reachable after the change.

A family of tables shares one such invariant **exactly when it is safe to
pick a table afresh at every question**. One invariant handles any mixture.
Conversely, take the states reachable under all mixed choices as the
invariant. Mixing tests whether a proof can be shared. Actual calls can stay
in one world throughout.

*Proved.* In [the AnTT files](./src/), `Policy.antt` proves
`survives` and `mixing`. `Cut.antt` computes the list for a finite cover
of dispatch steps and proves acceptance sound. `Hooks.antt` and
`Guards.antt` prove the impossibility and the exact two tests.
`Devices.antt` checks lookup, both hooks and the caller's ending on five
hand-written images with RFC 02's own dispatch and step, including both
orders. The link to Julia source is by inspection.

*Ran.* From `docs/frontier/rfc02/round-1227/may-i-add`, `nice -n 19 "$ANTT" check --no-cache -j 2 --process-memory 4GiB src`
checked all 78 declarations without holes. Use `nice -n 19 "$J" -O1 --startup-file=no --threads=1 FILE`
for `hooks.jl LR` and `hooks.jl RL`. Run `property.jl`, `context.jl`,
`type_property_error.jl`, `known_convert.jl` and `known_precision.jl`
both normally and with `--compile=min`. [Exact paths and commands](./README.md).

## What the authors could promise

*Read.* Julia's assertions already cover all ages. Consistency compares
inputs related by `===` across the method’s lifetime. Deleting an unused call requires
no visible effects, no escaping exception and termination
(rc2 `base/expr.jl:604–615,637–660,674–719,837–844`).
All [12 cases] inferred with the caller’s
mark removed list `getproperty` (RFC 02 `marks/out/1.14.0-rc2/RULE.tsv:92,127–132,134–138`).
The study kept **callee marks** (`marks/rule.jl:1–3,149–159`).

*Guess* for the contracts below. *Read* references are in rc2 `base/`.
*Ran* comparisons give ordinary compilation first, then minimal.

- **Reflection.** `ismutable` asserts that a property is a `Core.TypeName`
  (`runtime_internals.jl:847`). Returning a string normally for `:name` breaks
  that assertion. The caller printed `goes on` under normal compilation.
  Minimal compilation raised `TypeError`.
  Even a real TypeName can belong to another type. In my unmarked copy
  that changed false to true without throwing, in both modes. Two field
  reads stayed false.
  For a representation fact, change the source to use `getfield` twice
  and verify the remaining operations. Honor dispatch in existing source
  (`docs/basedocs.jl:3882–3887`). My rule permits properties on types.
- **Conversion.** When the API calls for user conversion, keep dispatch.
  `Float64[x]` inherits effects of conversion and other selected calls.
  Claim no effects only after checking those calls and construction. The
  conversion counter was 0 versus 1 (`array.jl:445–460,1055–1060`).
- **Tuple access.** Require an initialized field and an in-range index.
  Out of range with checks off violates the promise of defined behavior
  (`:noub`). Julia owes no particular
  exception (`tuple.jl:35`, `docs/basedocs.jl:2622–23`, `expr.jl:793–798`).
- **Rationalization.** Expose numeric context throughout or drop folding.
  At one world the body behind `rationalize(Int,π)` gave different
  rationals at 20 and 256 bits in both modes (`mathconstants.jl:32–37`,
  `irrationals.jl:144–151`, `mpfr.jl:1072–73,1091–94`).
- **Byte hashing.** Require terminating callees and a decreasing bound on
  bytes remaining. Every read can finish while the loop never ends
  (`hashing.jl:523–527,551–591`). This needs a separate progress proof.

## First implementation and falsifier

*Ran.* In `context.jl`, old code received a new subtype and hit `FieldError`.
Even a frozen table needs an input domain.

*Guess.* Generalize `Devices.lookup` to verify literal replies for arbitrary
method histories. Fix the caller body, guard the argument types and check
the actual calling age. Require complete lookup and body evidence. Decline
unknown code and age switches. Recheck dependencies before any compiled use.
One accepted case with an escaping error would refute the implementation.
Look first for an omitted lookup failure or an untracked nested call.
