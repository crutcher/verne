# One evaluator for the definition of Julia

[This Rattle library](src/lib.rt) executes a small language. A generator
expresses the current [definition](../definition) in that language and
AnTT checks the translation. The two closed programs we need have meanings
`move ours` and `view`. They include the choice of methods. A change to a
Julia operation can change these programs without changing the evaluator.

## How fast it is

**A move takes 1.0 to 1.3 ms on short pieces of programs and about 2 ms on
longer ones**, as a second agent measured it. That is at least 13 times
faster than the first complete version, and about ten times slower than the
[interpreter whose code a script writes](../speed/DESIGN.md) on ten very small programs
(2,701 against 275 µs).

| CPU µs per move | First version | Now | Times faster | Now, nine longer pieces |
|---|--:|--:|--:|--:|
| Checked by a second agent | 17,673 | 1,316 | 13.4 | 2,022 |
| Checked again, both versions built anew | 16,898 | 1,034 | 16.3 | 1,875 |
| Measured by its author | 11,833 | 752 | 15.7 | 1,212 |

Each row is the median of three passes on one shared machine. The short sample is ten
programs with 851 moves together: four ended, six were stopped at 100 moves.
The longer pieces have 5,850 moves. The time is that of the whole process:
it includes loading, one view for each move, printing and freeing memory.
Runs of the same build differ by up to 75%, so read a time as a range.

**What it ran.** 708 programs of the conformance set were tried, each on one
or more of the builds made along the way, for up to 590 s each. 664 finished,
with the moves, ending and output of the unproved evaluator. The other 44 ran
out of time. The build that is here finished 159 of the 203 that its author
tried on it, and 435 of 437 in the check. The two groups overlap. No single
build was shown to finish 500 programs *and* to take 1 ms a move.

**Against Julia 1.14.0-rc1**, 657 of the 664 agree on output and on the type
of an uncaught exception. For five of the 657, rc1 printed only a message, and
the type came from the program's image. In another of them the type agrees and the
exception's fields don't. Return values and those fields aren't compared at
all. The seven that differ: three warnings about scope on stderr, and the
numbers in closure names, an array's type, a weak reference and an extra line
on stdout. The theorem says nothing about Julia.

**Where the time goes now** is spread out: binding effects and subtyping lead,
with 5.9% of the machine's steps each. The 24 native operations together take
3 to 8% of the time. One more of them would probably gain little; that is a guess.

The scripts and raw tables of the author's runs were removed in 39418c733.
The commit before it has them.

## The definition that this follows

The proofs are about the definition **on this branch**, and that has moved on
elsewhere. Against `rfc02/trunk` at d8f12eb8b, `generate.ts` doesn't get
through. We tried, going around each stop to see the next. The checker then
accepted 5,964 declarations and not 257; most of those only depend on these:

* the generator refuses two functions that call each other on the same type
  (`argument_type` and `type_inside` in `Define`) and a triple in the state
  (the `directory` event), and its proof of one pattern match in
  `TypeRows.name_order` fails;
* the event numbers for names, `using` and exports moved by one. They are
  written out in `gen`, in `machine/src/Core.antt` and in `src/lib.rt`;
* a recorded answer can now hold any value (`file_result`). The proof that
  an observation has one encoding, and the reader in `gen/Talk.antt`,
  need a case for that;
* `terms/table.ts` must run first, and the check needs a higher step limit.

So it takes work by hand in the generator and in a few small proofs, and then
the one command again. More may come up behind the 257.

## The design in one page

**Boundary.** Start with a state `s`, a log `l`, a move budget `b` and fuel
per call. In memory the two code trees must be `Finish.step` and `Finish.see`,
the value must be `Encode.encodeState s`, and the input trees must be
`Replay.schedule l` and `Replay.fallback`. Start with an empty observation
vector. These are specific trees, up to sharing. The proof checks the encoders
and the meanings of the code. It trusts the AnTT kernel and its native
natural, character and string operations, the Rattle verification tools,
compiler, runtime and libraries. It assumes enough memory. Extracting
normal forms with the checker cache, loading precisely
those trees from files, selecting a Julia image and log, and displaying
the returned trees as bytes or text are outside the proof. A stream is a
list of naturals. The host checks that each fits in a byte. There is no
parser or image exporter here.

**Values and types.** A value is a natural, a pair or a closure of code
and a saved value. Environments grow by pairing. [A type code](terms/src/Term.antt)
denotes a mathematical type and a relation `Rep` on its elements and values.
It is either a supplied relation, a product, or an arrow. At an arrow, for
every related argument, any successful call must give a related result.
Nothing requires equality of closure syntax or termination of the call.
A term packages instructions, a function from environments to meanings,
and the proof that running the instructions respects this relation.

**Machine.** The [instructions](machine/src/Core.antt) read literals and
variables, project fields, compose, fork, make or call closures, split at
zero, open fixed points, do [arithmetic](arithmetic) and try native code.
A closed term starts with zero in its environment. A call can keep the
function in a frame until its argument returns, then enter it directly.
The positive branch of split gets the predecessor. Consecutive positive
branches form a case table. The machine follows them in one borrowed walk
and builds the remaining predecessor at the default arm. A fixed point receives
its own closure with the original parameters. Every transition spends
fuel. When a literal, variable, projection or lambda can supply an
operand directly, the enclosing sequence, fork or application can
consume that operand in the same tick. A closed literal or lambda
can also supply an operand. The [proof](terms/src/Sound.antt)
expands such a step locally to recover the term rules. Returning
with no frames enters the final state. Reading that state
costs one more tick. The Rattle contract is equality with `Core.run`,
including on malformed input.

**Sharing calls.** A `memo` instruction enters its body. The [replay
proof](machine/src/Cache.antt) lets the driver remember the result up to
the first return to an empty stack. That result costs exactly the same
fuel above any caller's stack. The [markers](gen/emit.ts) cover method
choice, supertype searches and closed function values used by effect
binding and subtyping. Each prefix keeps up to 64 entries, then clears
them together. A miss can use a fresh local table one level deeper.
At the limit a marker simply enters its body. A hit requires the same
code and equal input trees. A shared pointer proves equality. Fresh pairs
and numbers can also match up to a depth limit. A miss or an incomplete
comparison cannot supply an answer.

**Execution.** `Rc` shares the trees. The proof sees ordinary values. The
evaluation loop, its continuations and the release of last owners use
explicit stacks. Call `one::release` on a deep returned value. Ordinary
derived destructors can recurse if a client drops the last reference itself.
The [prefix loop](prefix) observes before each move and once at the limit.
It records one view per completed move. A failed move consumes no input and
leaves the previous state in place. A failed view gets its own indication.

**Promise.** [Talk.complete and Talk.missing](gen/Talk.antt) give the
original [Report](../stackless/basis/src/Prefix.antt) and the two output
streams for the completed prefix. Report bounds the count, identifies the
state with `run ours (prefix l n) s` and justifies the reason. A successful
last observation decodes to `view` of that state. A failed observation gives
the exact failed call instead. This is partial correctness against the
definition. It guarantees neither progress nor agreement with an external
Julia implementation.

## Build and try it

Use the [repository toolchain](../../../TOOLCHAIN.md), Bun and the matching
AnTT. In the shell examples, set `RATTLE` to the absolute path of the Rattle
checkout, `ANTT` to the checker, and `EVAL_WORK` to an existing scratch
directory. Set `IMAGES` to a directory with single-program AnTT images and
runners from the [conformance exporter](../definition/tools). For the example
it must contain `C053Image.antt` and `RunC053.antt`. Run from the repository
root. In a new checkout run `docs/frontier/rfc02/definition/check.sh` once first: it writes the
project file that `generate.ts` reads. The first three commands after the build need no images.

```sh
D=docs/frontier/rfc02/one-evaluator
export RATTLE ANTT EVAL_WORK IMAGES
export JOBS=1
nice -n 19 bazel build --jobs=1 //$D:one //$D/terms //$D/prefix/bridge \
    //$D/observe //$D/demo //$D/prefix/demo
nice -n 19 bazel test --jobs=1 //$D/prefix:prefix_test
nice -n 19 bun "$D/small.ts"
P=$(nice -n 19 bun "$D/generate.ts" --no-cache)
nice -n 19 bun "$D/writing.ts" "bazel-bin/$D/demo/demo" "$P/work/code"
nice -n 19 bun "$D/image.ts" C053 --project "$P" > "$EVAL_WORK/C053.shared"
nice -n 19 bun "$D/play.ts" "bazel-bin/$D/observe/observe" \
    "$P/work/step" "$P/work/see" "$EVAL_WORK/C053.shared" 51 2000000000
```

The small run checks a fuel refusal, `Lists.nth` at index 1 giving 8,
`Maps.get` at key 3 giving 33 and `Maps.put` changing 3 to 44 while keeping
1 at 11. It also checks a hash and a joint run. The writing test compares
23 numbers with the answer in [Writing](gen/Writing.antt).

The last two arguments of `play.ts` are the move budget and the fuel for
each call of either term. C053 takes 50 moves, raises `TypeError` and writes
nothing. Try `0 2000000000` for a budget stop, `51 20000` for an unfinished
move and `51 0` for a missing view. To read the reference directly up to the
first host request, use `nice -n 19 bun "$D/image.ts" C053 --quiet 51`.

`generate.ts` makes a fresh project and prints its path. Bazel checks the
fixed libraries. The separate AnTT check in `generate.ts` is essential.
It checks the generated bodies and proofs against the definition. With
`--no-cache` this check rechecks imported declarations too. The later
normal form commands can use the cache. Inspect `$P/src` for the exact
proofs and `$P/work/check.log` for the verdict. The generated modules,
shared normal forms and images can be large. Keep them in scratch space.

## Adding a native operation

Start with the original term. A native can answer only those inputs that
are cheap to handle. The instruction `attempt op slow` runs `slow` on the
same environment and stack when the native declines. A successful answer
goes directly to the continuation. The instruction costs one tick in both
cases. The work inside it is bounded by the native's own termination proof.

1. In [Core](machine/src/Core.antt), add a constructor to `Native` and
   define its `shortcut` on value trees. Return `none` to decline. A Julia
   option with no payload is an ordinary value, so return `some absent`
   for that. Define behavior even on malformed trees.
2. Mirror this in [the Rattle machine](src/lib.rt). Extend the model of
   `Native`, dispatch in `native` and prove equality with the tree function.
   A borrowing loop can keep the answer unchanged as its invariant. See
   `lookup` in [Invariants](proofs/Invariants.antt). Append the opcode to
   the wire reader and the shared native table in `graph.ts`.
3. Prove that each answer represents the original meaning for every
   related environment. [Fast.trial](terms/src/Fast.antt) handles refusal
   and arbitrary continuations once. For a curried two-argument function,
   `Fast.binary` puts the trial inside both binders. [Index](terms/src/Index.antt)
   proves the result by induction over the source list. The proof never
   inspects the element. The generator uses this term for `Lists.nth`.
4. Add the wrapper to `wrappers` in [emit.ts](gen/emit.ts). Pass the old
   term and its equation, including when the proof composes other equations.
   A proof using generated data types belongs beside [Events](gen/Events.antt).
   Register that module in `gen/gen.ts`. Check both a hit and a decline,
   build the libraries and rerun the full generator check above. No change
   to the definition, the prefix proof or the other terms is needed.

## Reading the proof

* [Sound](terms/src/Sound.antt) proves rules above an arbitrary saved
  continuation. `Term.correct` specializes them to a complete call.
  [Programs](terms/src/Programs.antt) and [Runs](terms/src/Runs.antt)
  give small examples. [Demand](terms/src/Demand.antt) delays unused
  branches. [Index](terms/src/Index.antt) walks a list and a natural
  together, with an interpreted fallback.
* [History.correct](terms/src/History.antt) is the induction for a group
  of recursive sorts. Each constructor has a row of recursive field
  numbers. A call on a node returns its answer paired with its children's
  histories. These are delayed. A match evaluates only the histories
  it asks for. An arm can use a grandchild's answer. The proof needs field
  routes, an induction rule and a law for the arm. The machine sees just
  a fixed point, branches and projections.
* `nice -n 19 bun "$D/terms/table.ts"` regenerates the checked-in tables
  from `State.antt`. [The schema](terms/schema.ts) instantiates the rule
  for `Ty`, `Var`, `Val`, `Place` and `Vals` together. Its second entry,
  `Ref`, exercises the same generator in a separate checked example.
  The move still uses [the compact Ref encoding](terms/src/Enc.antt)
  and `Small.foldRef`. The table generator handles unparameterized sums
  with named field types and available leaf encoders. A new index, a
  function field or a different recursive shape can need more work.
* [The translator](gen/emit.ts) reads the standalone core reachable from
  [Roots](gen/Roots.antt). It generates typed terms, eliminators, pattern
  matches and equations. The checker must accept each body and the final
  equation against the imported source. A translator mistake can prevent
  a build. The proof requires no correctness assumption about how the
  translator chose a body. In `$P/src` see `Perform0.eqVerbs_perform`,
  `Settled0.eqStep_settled`, `Whole.eqWhole` and `View0.eqMeaning_view`.
* [Quotation](gen/quote.ts) keeps alternatives lazy. The relation for
  `Choice.way` stores its tail under `Later`. The [fold](gen/folds.ts)
  delays the induction hypothesis too. The expansion of `Choice.or_try`
  suspends the second search. Each caller still has to satisfy its equation
  against the source. Asking for the first successful binding need only
  construct that answer and a closure for the rest.
* [Give](gen/Give.antt) shows how a native can return a function. For
  `give x >>= f` the first call returns a closure holding `x`. Once it
  receives `f`, it calls it on `x`. The law works for any representation
  of `x` and any related continuation. The other eleven effects decline.
* [Filter](gen/Filter.antt) factors candidate search into a shortlist
  followed by the full matching rules. The [native](gen/Sift.antt) can
  discard an event only with a reason from the original filter. A
  survivor still has its original event number. [Kinds](machine/src/Kinds.antt)
  proves that the scan can index declaration kinds once in a vector. It
  proves each bit equal to the corresponding lookup in the same input.
  Module lookup uses
  [Events](gen/Events.antt) and [Imports](gen/Imports.antt).
  [Ground](terms/src/Ground.antt) proves that one bounded search for
  variables suffices to answer two different tests on closed types.
  [Unions](terms/src/Unions.antt) proves the native right fold on lists
  of up to 24 types. With a longer list the ordinary definition runs.
* [Finish](gen/Finish.antt) supplies both programs to the [bridge](prefix/bridge/src/Closed.antt).
  [Replay](gen/Replay.antt) gives the concrete encodings and the exact
  recorded views. [Talk](gen/Talk.antt) proves the decoder inverts the
  sight encoder. Reading acknowledged requests gives exactly the definition's
  `talk`. For `stream true` take the write bytes to descriptors 0 and 1
  in order. For `stream false` take the others.

## Output and limits

[The host](play.ts) runs thread zero. It proposes a finite answer log and
replays from the beginning if another request needs an answer. Only the
last replay contributes output. It checks supplied replies against the
actual requests. The theorem permits arbitrary schedules. Missing entries
mean thread zero and `quiet`. See the [input format](prefix/demo) and
[recording driver](observe) to run a different schedule.

The JSON result gives `moves`, `reason`, `end`, stdout and stderr as hex
in `out` and `err`, the number of requests, seconds for the last compiled
process and total seconds across attempts. A return hides its value.
The ending can also give an exception type, exit status or the definition's
own stop. All four are `over`. `budget` means the move allowance was spent.
`uncovered` means the state was live at an interruption. With `no view`,
the option tag of `State.over` justifies the reason. The driver never
guesses the missing observation.

Fuel bounds transitions. The cost of a transition depends on arithmetic,
allocation and release. An elementary power refuses exponents above 4096.
[Power](terms/src/Power.antt) uses two such powers for exponents up to
8192. Set `SINGLE_POWER=1` at generation to reproduce the shorter range.
An arithmetic refusal and a fuel refusal both give no value. File indices and budgets
fit in 64 bits. Literals and values may be larger. Recording retains
one observation per move, and the host has separate process time, output
buffer and entropy limits. None of these limits establishes a bound on
how many moves a Julia program needs.
