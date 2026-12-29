# Does an exported Julia image account for every matching method?

An image contains the methods the definition can use. It can also carry a
list of old methods left out. Before allowing a call, a guard checks whether
one of those rivals could change the answer. How often is a real match
missing from **both** the image and the list available for that call?

**28 of 363 matches were missing.** They belonged to 16 calls, all refused.
The guard let 150 of the 200 calls through. On those calls all 265 matches
were present and each winner agreed with Julia. This is evidence about
initial method choice on this draw. It gives no general guarantee about
the exporter, later worlds, method bodies or the results of running them.

The draw, images and guard use revision `4b7c7dfe5`. A later exporter
at `09ccee74f` has a separate branch for open `UnionAll` objects. Its
results are outside this count.

| Questions | Calls | Julia matches | Held | Listed | Defeated | Missing | Guard stops |
|---|---:|---:|---:|---:|---:|---:|---:|
| Calls observed in scripts | 100 | 182 | 182 | 0 | 82 | 0 | 0 |
| Array calls in a sparsely traced image | 100 | 181 | 153 | 0 | 58 | 28 | 50 |
| Same array calls after tracing all of them | 100 | 181 | 181 | 0 | 81 | 0 | 0 |

The last row is a repeat. In the second row all 50 stops lacked a usable
list. Without the guard, 34 would choose Julia's method, 11 a different
method and five no method. The 16 missing winners account for the last
two groups. The definition could decide the fit of every reference match.

## Why the image matters

Take `length(Base.OneTo(2))`. In script D0607, lookup sees all seven
matches. In the sparse image it sees just the method on `AbstractArray`.
It misses even the winning method on `Base.OneTo{T}` for certain integers.
This is one of three signatures shared by the two halves of the draw.
Each loses its winner in the sparse image.

For a separate check with **200 distinct tuples**, keep the grid and take
the [next three script queries](additional.tsv) in the same scripts in
place of the repeated tuples. They add 18 held matches in place of 12.
This gives **28 missing out of 369**. This check was added after seeing
the overlap. The original draw and its counts above stay fixed.

Here is a smaller example. Export [this function](reduced.jl).

```julia
t001() = (IndexStyle(Vector{Int}); BitVector isa Type)
```

Now ask that image about `IndexStyle(BitVector)`. Julia chooses the
method for bit arrays, returning `IndexLinear()`. The image holds only
the matching method for abstract arrays. Invoking that method in Julia
returns `IndexCartesian()`. The raw choice differs. The guard cannot
find a list or any other evidence and stops. [Two rows](reduced.tsv)
show both matches. This is a new question asked of an old image.
Tracing the second call itself changes what gets exported.

Why so few listed matches? For traced old tuples the exporter tries to
keep even the methods that lost ([matching](../definition/tools/export.jl#L1267)).
In a separate [control](listed.jl) trace `isodd(1.0)`, then ask about
a `BigInt` and about `missing`. The list names both absent winners.
[Both calls stop](listed.tsv). Neither control enters the totals.

## How the count works

* [The draw](DRAW.md) was fixed in commit `270437afd` before comparison.
  It gives 200 pairs of image and call, with 197 distinct tuples. It
  samples ten clusters from 1,163 script IDs. [The draw log](draw.tsv)
  gives block, script and number taken. D0745 and D0869 exceeded a million
  discovery steps. The next scripts in their blocks supplied the calls.
  The runner checks both export logs. The portability test drops type
  object slots from this half. It accepts only recursively named Base or
  Core data types and value parameters of type Int, Bool or Symbol.
  The other half crosses ten Base functions with ten array types. These
  are deliberate probes. The percentages cannot estimate a population rate.
* The discovery interpreter supplies the script queries. It must have
  cached the ordinary dispatch and recorded it in that program's trace.
  [The reference](reference.jl) runs in a fresh Julia. It loads neither
  programs nor exporter. It visits the whole method table using `Base.visit`
  and keeps a method exactly when the call tuple is a subtype of its
  signature. This retains shadowed matches. It checks against filtering
  `methods(f)` and uses `which` for the winner only. A second scan inside
  each export compares printed signatures. It checks visibility at the
  original world with Julia’s family lookup. Any disagreement aborts the run.
* [The encoder](encode.jl) takes declaration numbers from the image and
  translates the independent types with fresh binder numbers. [The
  observation](Measure.antt) uses the definition's `same_ty`, which can
  compare renamed binders. It checks that all held reference matches are
  active candidates and that lookup has no extra signature or unresolved
  doubt. AnTT checks an equality for every result vector. Julia writes the
  tables. The run compares them byte for byte and [recounts](totals.jl).
* Trust the selected inputs and traces, Julia's reflection, subtyping
  and specificity, type transport and numbering, the checker including
  its native number, character and string extensions, and the scripts
  that present its answers. The calculation checks the given data.
  It cannot certify the fidelity of a Julia export.

[The census](census.tsv) has one row per method per question. Group by
`image` and `q`. Rank 1 is the winner. The others are in text order.
`raw` and `guard` compare the two choices with that winner. A `leaf`
means lookup got a list, even an empty one. `ordinary` and `required`
give the two list lengths. `held` means a matching method event.
`listed` and `mandatory` mark membership in the two lists. `missing`
means all three flags are zero. `defeated` says the raw winner strictly
beats this signature. It can overlap the other counts. `fit` is the
definition's separate answer to whether the signature applies.

## What the proofs say

[Restore](Restore.antt) proves that after a guarded choice using a list,
appending candidates preserves the chosen event and static arguments.
For each appended candidate supply either membership in the mandatory
list or membership in the ordinary list and a successful fit.
`preserves` allows a mixture. `preserves_run` and `preserves_fitted`
cover the two separate cases. The database, event numbers, original
search order and recorded doubt stay fixed. The theorem requires exact
signature membership. The census uses `same_ty` and does not prove it.

### Can a type object borrow the list for its kind?

Suppose every omitted old method matching the object touches its kind,
every such overlap accepts the entire kind, and the kind's list covers
every such whole match. Then the list covers the object. [Kind](Kind.antt)
proves this implication and applies the ordinary restoration theorem.
The guard must actually find that list for the original query and must
accept. Selection and fit still use the original arguments. Julia
supplies the tests in [distinguish.jl](distinguish.jl).

Let `x = Base.StridedArray.body`. This type has a free variable. For
`getproperty(x, :var)` and the kind `UnionAll`, both scans find exactly
the methods on `Type` and `Any` with a Symbol. No signature intersects
the kind tuple only partially. In contrast, `eltype(x)` returns the outer
type variable and `invoke(eltype, Tuple{UnionAll}, x)` returns `Any`.
The method on `Type{<:AbstractArray{E}} where E` matches the object
alone. Copying just the matches for the kind would lose it.

In particular, `(eltype, x) isa m.sig` is false for that winning method.
The ordinary tuple has already forgotten which type object it held. The
dispatch tuple uses `Core.Typeof(x)`, here a `TypeEq` with a free variable.
The live frame in the definition instead carries the object itself as
`only (typ t)`. The two tests of the example are separate.

How far does this work for `getproperty`? A [second scan](kinds.jl)
starts with every defined, nondeprecated type binding among all names
in Core and Base. Follow each successive `UnionAll` body and keep the
bodies with free variables. Group distinct dispatch tuples by the
object's kind. For [all 816 tuples](kinds.tsv), the kind and the object
have identical matches and the same winner. None of the four kinds
has a partial overlap. This is a separate test of Julia's method table.
It does not test 816 exported lists.

Widening to `Type` fails even here. There are two partial overlaps,
on `TypeEq` and `TypeEgal`. Two of the 816 tuples change winner,
both on `TypeEq`. For example, `Core.Type.body.parameters[1]` returns
`Core.Type.var`. Forcing the method on `Type` with
`invoke(getproperty, Tuple{Type,Symbol}, Core.Type.body, :parameters)`
throws `FieldError`. The scan also checks this difference for
`Core.TypeEgal{Int}`, outside the 816.

[Borrow](Borrow.antt) checks the wrapped script
`println(Base.StridedArray.body.var isa TypeVar)`. Move 59 stops with
both matches held, but no list for the open query. The kind supplies
35 ordinary rivals and no mandatory ones. Retrying just that move with
a substitute index clears all 35 on the actual arguments. With the original guard
on every other move and a host accepting stdout writes, the script writes
`true` and a newline and returns `nothing`. This local experiment leaves
the definition unchanged.

In the later revision the exporter can emit an empty list for a
`UnionAll` object when every remaining method has been ruled out.
It keeps singleton constraints as possible rivals. See
`definition/tools/omitted.jl` lines 18–20 and 164–170 at `09ccee74f`.
This addresses the refusal without requiring a borrowed list.

### How far can an array exclusion reach?

[Disjoint](Disjoint.antt) separates two questions. Two array type
objects are distinct under `same_ty` if their closed, nullary element
types have different declaration numbers. Neither rank matters.
For the fit test, also require the definition's parameter equality
to answer no. The theorem `sound` proves both conclusions when the
test `different` succeeds. The test applies only to a fixed slot
requiring an exact array type object. [Both outcomes](CheckSlots.antt)
are checked for a slot requiring `Vector{UInt8}`, with Float64 and
UInt8 as elements.
A [scan](slots.jl) found [six such fixed slots](slots.tsv) in the clean
table. Four are constructors and two belong to `unsafe_wrap`.

The proof also gives a necessary key, 107, for that position in a
refusal. It cannot explain a zero key on the object in `getproperty`.
The [yardstick log](../yardstick/LOG.md#calling-methods-on-new-types)
reports 107 stopped programs. The [historical images](../yardstick/README.md#L35)
lack the guard's index. The total alone cannot tell us how many would
finish after changing the guard.

Given the saved tables from `evaluator/count.ts`, run
`julia --startup-file=no -O1 --threads=1 stops.jl TABLE...` here, in
chronological order. [The filter](stops.jl) checks the totals and finds
refusals with key 107. An empty result rules out any gain. Otherwise
the matching programs still need replay. The theorem `still_beaten`
shows that filtering the mandatory list preserves every previous win.
Leave the ordinary list, the chosen method and all other checks alone.

## A finished program can still give the wrong answer

A separate test at `09ccee74f` uses the ordinary guard from boot.
Run each line as its own script.

```julia
println(eltype(Vector.body) === Vector.var)
println(eltype(Array.body) === Array.var)
```

Julia prints `true` in both cases. The checked evaluator prints
`false` and returns `nothing` in both. The test checks the bytes and
the return value. It never supplies a replacement list. These two
scripts are outside the sealed draw.

For each exported image the check also asks the guard about that
exact body. It finds three held matches and selects event 265 with
the outer type variable as its static argument. A correct method
choice alone cannot guarantee the right answer.

The method at `abstractarray.jl:246` tests whether its static
parameter is defined. A type variable can itself be the value bound
to that parameter. In this revision `defined` treats such a
value as unset and `settled_static` refuses to read it. That would
send the method down its `Any` branch
even with the right winner. The output check alone does not prove
the cause.

Repeat this separate check from the repository root with

```sh
nice -n 19 docs/frontier/rfc02/roster/later.sh --no-cache
```

## Repeat the comparison

From the repository root, with Bash, Git, Julia 1.14.0-rc1 on x86-64,
AnTT and the matching Rattle libraries at `3237c149`, run

```sh
nice -n 19 docs/frontier/rfc02/roster/run.sh --no-cache
```

Set `JULIA` and `ANTT` to the binaries, `RATTLE` to the checkout,
`YARDSTICK` to the saved collection with `corrected/images` and
`corrected/in`, and `EVAL_WORK` to a scratch directory if the defaults
do not suit. The command extracts the definition and wrapper at
`4b7c7dfe5` from local Git. It prints the scratch path and keeps the
generated proofs there. The final check with `--no-cache` checks them
from scratch. To recount the saved table alone, run
`julia --startup-file=no -O1 --threads=1 totals.jl census.tsv` here.
