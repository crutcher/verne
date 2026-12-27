# Can identical Julia callers disagree?

From the repository root, run this with the tools and scratch directory
listed under Replay below. It uses one CPU and needs no build.

```sh
nice -n 19 taskset -c 0 docs/frontier/rfc02/round-1227/upgrade/round2.sh
```

[Prior prediction](FALSIFY.md) gives the conditions for dropping the claim.
[look.jl](look.jl) reads the two method orders and the unrelated method
edit from the installed 64-bit Julia 1.14.0-rc2 test file. It inserts one
conditional before the third method in memory. The file stays untouched.
The script exercises those calls in isolation. It does not run the suite.

Each row starts a fresh process. The prior action is none (`cold`), an
Int8 lookup (`other`), an ordinary call, an Int lookup (`which`), or
passing the function to a branch that skips the call. The unrelated
column is the type looked up on NoLosersBit.f before its Int addition.
The next columns give the caller used early and the three method worlds.
At the old world, after all three methods, read the direct result and
that caller's result. At the next world read left, right and direct.
`ME` requires a MethodError on this function, argument and world.
Check the two `which Int` rows for each order. Does the value follow
the caller used early? The script reports the observations either way.

[Refresh](src/Refresh.antt) checks reuse of a prior success across
appended events. The hierarchy must agree, with no new removal.
It reads the old signature by event number. A cache could save it,
the old prefix length and the prior removals. Only added candidates
need fitting and comparison. To get a new answer after a failed or
uncertain check, use full choice. [Cycle](src/Cycle.antt) checks the
two orders on signatures copied by hand. No translation, runtime
behaviour, method body or speed claim follows from the proof.

# Which successful calls survive an upgrade?

See [the upgrade test](UPGRADE.md) for the rule, proof and limits.
From this directory, run `nice -n 19 ./replay.sh`. The earlier pattern
study continues below. Its original [report](given/types-report.md)
describes a different contract that requires settled equality on all calls.

# Will the same methods still win?

Give the checker a single history, two event counts and a fixed-arity
pattern. In [Real.antt](src/Real.antt) the old methods are `f(::Any,::Any)`
and `f(::T,::T) where T`. Adding `f(::Any,::Union{Bool,UInt64})` changes
`f(1,true)`. It preserves every `f(x,1)` for `x::Real`. Different inputs
in that pattern can still have different winners.

[Fresh.antt](src/Fresh.antt) shows the opposite trap. Start with a
fallback and three more specific first slots, Signed, Unsigned and Bool.
All four methods require Int second. Adding Integer in the first slot
leaves all twelve prior integer types alone. A new direct child of Integer
now gets the addition instead of the fallback. [fresh.jl](fresh.jl)
exercises both examples independently of the draw.

## Replay

Use Bash, Bun, the installed AnTT checker and its Rattle checkout, and
64-bit Julia 1.14.0-rc2. Set `EVAL_WORK` to an existing scratch directory.
The default paths are in [antt.sh](antt.sh) and [check.sh](check.sh).
Override them with `RATTLE`, `ANTT` and `JULIA`. From this directory run

```sh
nice -n 19 ./check.sh
```

This redraws the tables, computes the predictions, runs the Julia
comparisons, checks the saved files byte for byte and checks all permanent
modules and the generated claims with cache reads off. It needs no build.
[CONCRETE.md](CONCRETE.md) describes the earlier individual-call trial.
Its extra generated checks are separate, in [concrete.sh](concrete.sh).

To keep the generated proof text for inspection, run the following here.
The scratch directory is printed at the end.

```sh
work=$(mktemp -d "$EVAL_WORK/inspect.XXXXXXXX")
nice -n 19 bun predict.ts "$work"
UPGRADE_CHECKS="$work/Predict.antt" ./antt.sh nf --no-cache src/Checks.antt results > "$work/answers.nf"
nice -n 19 bun predict.ts "$work" "$work/answers.nf"
cp ../out/{METHODS,LIBRARY}.tsv "$work/"
nice -n 19 bun library.ts "$work"
UPGRADE_CHECKS="$work/Checks.antt" ./antt.sh check --no-cache src
echo "$work"
```

## Contract and finite groups

The checker uses three outcomes based on [Patterns](src/Patterns.antt).

* `Safe` requires two settled, equal choices for every input under the
  pattern. A slot is an exact concrete type, or a nominal family with all
  parameters free. Partly pinned patterns need an additional predicate.
  For a family a witness follows any finite number of
  direct parents. Its argument must be an ordinary named leaf. The
  function type is fixed separately. Argument count must match.
* `Change` gives one tuple under the pattern with two settled, different
  choices. It can supply the new declarations needed for that tuple.
* Otherwise the result is unknown. A refusal counts even when both worlds
  refuse alike. `Blocked` in [Witness](src/Witness.antt) exhibits such an
  obstacle. An unknown need not have a refusal witness.

Both worlds use the same enlarged declaration table. Append any list of
completed declarations, including none. Keep the original identities,
modules, events and parent relations of old types. A world sees its own
prefix of events. There is no limit on the length of the appended list.
The quantifier ranges over raw declaration lists. It even admits malformed
suffixes. A pass therefore covers legal method-free type growth. A change
still needs a legal witness. The Julia drivers check the concrete examples.
The intended growth model excludes renumbering, rebinding
and changing the old hierarchy. A winning event means its original
position. Two ambiguities compare equal, as do two absences.

[Groups](src/Groups.antt) records a hit, miss or doubt for each addition,
including the function test. Other events have a fixed digit. Replay filters
by prefix, table and removals. [Decision](src/Decision.antt) proves this
produces exactly the choice of the definition up to statics and refusal
text. Ranking depends on event numbers and signatures. A diagonal
winner can bind different types for different inputs. For one input
across worlds, [Origin](src/Origin.antt) and [Single](src/Single.antt)
recover equality of the full answers, including statics.

At fixed declarations and m events there are at most 3^m keys.
Across extensions [Future](src/Future.antt) adds a ternary score for each
surviving candidate in each world. It tests whether that candidate beats
all its competitors. Thus 3^(3m) bounds even this space. No ordering law
or invariance of specificity under type growth is needed. The `All`
conjunction enumerates the space. `coverage` specializes it to any group.
`constant` factors both choices through the group. `certificate` requires
a proof that the allowed groups include every input under the pattern
and that every allowed group passes. An overestimate may cost a pass.
An arbitrary failing group cannot stand in for a concrete witness.

The finite bound alone does not decide which groups are inhabited.
The scripts exploit smaller descriptions and symbolic reduction instead
of expanding the exponential bound.

* [Nominal](src/Nominal.antt) reduces a parameterless target name other
  than Any or Tuple to a bounded ancestor walk. Any succeeds immediately
  at positive fuel. The path can pass through parametric types. A matching
  declaration must have no parameters. A two-name union can use separate
  tests on a closed, unsplittable input. An earlier doubt can survive in
  the tail of a later hit. The fixed-arity product lemma takes scalar
  answers with no such extra tails, and handles whole-tuple identity
  separately. The general key uses the actual fit, including such tails.
* [Diagonal](src/Diagonal.antt) treats a single repeated covariant
  variable with a simple upper bound. Equal leaves use the bound.
  Different leaves require two negative comparisons and distinct syntax.
  The proofs expose those hypotheses. [Real](src/Real.antt) also proves
  that the unbounded binary diagonal settles on any two named arguments.
  [Free](src/Free.antt) leaves the open argument's number, parameters and
  every future declaration symbolic. The proof need only settle each
  possible key. It can exploit an early miss on a fixed first coordinate.
* [Separate](src/Separate.antt) revisits lots 23 BZ and 27 WZ after the draw.
  Equal types suffice. For distinct types the two constructor names must
  be absent from each other’s inspected parent chains. The variable name
  must also differ from Any and Tuple. This implies the negative comparisons
  even at exhaustion. The raw append operation imposes no such conditions.
* There is no reduction here for nested binders, invariant parameter
  constraints, type-valued arguments, lower bounds or Vararg. They can
  use the general key if their fits can be bounded. In particular the
  classifier never widens a union under a binder or sorts such a union.
  See [1144](given/issues/1144.md) and [1145](given/issues/1145.md).

## Read or replay a draw

See [BLIND.md](BLIND.md) and [patterns.ts](patterns.ts) for the draw and
[DRAW.tsv](DRAW.tsv) for the order. Combine the before and added
columns for the second world. Positions start at zero. A and Z are Any
and Integer. S and U are Signed and Unsigned. I, B and W are Int64, Bool
and UInt64. L is Union{Int64,Bool} and R is Union{Signed,UInt64}. An
equals sign introduces a diagonal with the following upper bound.

[Cells](src/Cells.antt) uses the singletons I, B and W and the remaining
signed, unsigned and other integers s, u and z. Each residual band allows
arbitrarily many identities. There are 36 ordered pairs of bands. Within
one residual band the ordinary code means equal types and a trailing !
means unequal types. That adds three cells. [Trial](src/Trial.antt) maps
these cells to nominal fits. [CELLS.tsv](CELLS.tsv) gives both
worlds, including absence and ambiguity. In AnTT the codes are 0 for
absence, 1 for ambiguity, 2 for refusal and 3 plus the event number for
a method. The generated proof checks the actual fit keys of representatives
and the two score lists, each with an arbitrary declaration suffix.
`transfer` states precisely when another input can use a cell's score.

[PATTERNS.tsv](PATTERNS.tsv) is stricter. Each safe row has a
symbolic proof. Each change row has a checked concrete witness. For
unknowns, `depth` in the left column means a checked refusal under 62
new abstract parents. `diagonal` means that a comparison premise is open.
The number of differing cells counts nominal cells, never all possible
future types. See [predict.ts](predict.ts) for the proof generator.

[blind.jl](blind.jl) takes every concrete descendant of Integer found
recursively in Core and Base, checks the exact set, and adds FreshSigned,
Direct and Tagged{Int64} after both worlds have been saved. Each method
returns its event number. On a MethodError the driver asks for matches
including ambiguities at the saved world. All five patterns share one
square of calls per table. Count only ZZ rows of
[OBSERVED.tsv](OBSERVED.tsv) for totals without repetitions.
To print every pair for lot 0's Integer by Int64 strip, run

```sh
j=${JULIA:-$HOME/.local/opt/julia-1.14.0-rc2/bin/julia}
OPENBLAS_NUM_THREADS=1 JULIA_NUM_GC_THREADS=1 nice -n 19 "$j" -O1 --startup-file=no --threads=1 blind.jl 0 ZI
```

## A standard library

[showerror.jl](showerror.jl) walks the full typemap before and after
`using Printf`. It checks possible callable heads, signature shapes,
distinctness and the entire edit. It uses `methods` for a cross-check.
Any unreadable part stops this projection as unknown. All declarations
in [METHODS.tsv](METHODS.tsv) take IO first and, if present, Any
third. The only specialized second slots are concrete exception types.
For ordinary Julia values with IO first, the new binary method can
therefore affect exactly the new exception. A three-argument dispatch
can still call a changed binary method inside its body.

[LIBRARY.tsv](LIBRARY.tsv) gives both saved Julia choices on
IOStream for every mentioned exception and two controls.

For the checked patterns, use the following table. E stands for
Printf.InvalidFormatStringError. The open third slot ranges over named leaves.

| Pattern | Result in the projection |
|---|---|
| IO or IOStream, with Any, Exception or E | Change at (IOStream, E), method 11 to 49 |
| (IOStream, ArgumentError) or (IOStream, LoadError) | Safe, method 30 or 18 respectively |
| (IOStream, X, Any) for X in ArgumentError, LoadError or E | Safe, including method 16 on E |
| (IO, ArgumentError), (IOStream, Core.WrappedException) or (IO, Exception, Any) | Unknown, each admits a deep refusal |

The ternary probe uses Vector{Any}.
[PRINTED.tsv](PRINTED.tsv) uses an
IOBuffer to capture actual output. Both use the new type in the old
method table too. This compares method tables, independently of when
the type first became available to a caller.

[library.ts](library.ts) assigns fresh nominal numbers to the relevant
part of the tree and checks the scores and example patterns via
[Library](src/Library.antt). IO is 166, IOStream 167 and
Core.WrappedException 168. The projection preserves the relevant parent edges and
method order. It omits fields, method bodies and unrelated bindings.
Reading Julia, mapping types and decoding results are trusted steps.
The proofs concern the definition. These tests leave correspondence with
Julia on other inputs and the behavior of compiled call caches open.
