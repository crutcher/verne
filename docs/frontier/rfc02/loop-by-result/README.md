# Replacing a loop while keeping every pause

A program can stop halfway through a comparison. Knowing the final answer
and even the final process leaves that pause unspecified. Instead, jump to
the last loop head that fits **both** budgets. Let Verne take the remaining
steps, including the return. For [the sum](../base-methods/sum.jl) at
10,000 this cuts 200,018 evaluator steps to 38. Both runs need 150,012
fuel. One unit less and both run out in the last comparison.

## Run it

From the repository root on x86-64 Linux, with Bun, Git, tar and prlimit, run

```sh
nice -n 19 bun docs/frontier/rfc02/loop-by-result/run.ts --cold
```

Use a built Rattle checkout at `3237c1496bb7566637d2bacf51c67d8c984d4e56`
as `RATTLE_ROOT` (default sibling `rattle`), with its `antt` on PATH or
`ANTT` set to the binary's absolute path. Have
`92cd401b1784fbfc40c6932d00aa5e62f86c83c1` in local Git history.
**That is the Verne revision under test.** [The project builder](../base-methods/project.ts)
exports its crates to a temporary directory, reconstructs the proof
imports and opens `head_at` in a private copy. The two paths printed are
under `EVAL_WORK` or the system temporary directory. No network or checkout
edits are needed.

[run.ts](run.ts) computes a prelude image. [Tie.loaded](../base-methods/Tie.antt)
checks it against loading the prelude. The script checks the proofs
together and runs the [evaluator comparison](bench/README.md). Omit
`--cold` to allow AnTT's cache. Both modes rebuild the image.
The final run here took 209 seconds with the cache disabled, including
89.5 seconds for the image, 107.8 for the proofs and 11.6 for the
evaluator comparison. Peak resident memory was about 6 GiB. Times vary
with machine load.

## The rule

[Pause](Pause.antt) gives a small counterexample to using the final formula
alone. Start with the comparison signature already interned. One program
computes `1 > 0` and returns it. Another evaluates five literal `true`
values and returns the last. These well-formed instruction lists have the
**same final result and process for every fuel budget**. With six fuel
and six listener steps the first is still running. The second has finished.

* [Rule.Segment](Rule.antt) states that for **any** external binding and
  its state, exactly k ordinary turns keep running, leave no outstanding
  request or event at any boundary and reach the proposed **whole state**.
  Binding state must be restored. `checked` verifies short symbolic paths by
  reduction. `compose` joins them and `repeat` proves a trajectory by induction.
  `lift` appends arbitrary suspended callers, including their handlers and
  worlds, adding their length to the depth limit to keep the same room.
* A [row](Driver.antt) can decline or supply a positive certified segment.
  The driver ignores offers longer than the remaining listener budget and
  takes one ordinary turn on a miss. `agrees` and `back` prove equality to
  the ordinary listener and its backtrace for **every** budget, even with
  repeated hits. `Rule.finish` and `finishTrace` give the run-to-end laws.
* This meets the shortcut rule in RFC 10 (revision `ecb7d30b1`, lines
  19–45). It adapts [#2917](https://github.com/crutcher/verne/issues/2917)
  (`416efc7a5`, `eval/lemmas/Shortcut.antt`) to XCode, both bindings and a
  choice that may use the remaining budget. A fixed count can also decline
  when it will not fit. The [current listener contract](../../../../crates/verne/eval/src/eval_ir.rt#L4141)
  also requires the backtrace at a stop.

## What has to match

For the sum, [Route.Recognizes](Route.antt) is the obligation of a future
lookup routine. A conservative implementation can compare against a
certified template, with parameters for the fields generalized below.
No iteration of the input loop is a guard test.

1. Match the top code, body table, frame world, body 167 at instruction 3,
   the frame layout, Int64 slots, empty active handler and exception state,
   process and empty trace. Old instruction values can vary. Check for at
   least one spare call above the suspended callers. Decline on a pending
   request. [Fail.depth](Fail.antt) shows why room matters. With fuel 7,
   `s(0)` throws stack overflow at depth 1 and runs out of fuel at depth 2.
2. A site needs [Sum.Comparison and Body](Sum.antt) or an equivalent
   certificate. These are the named obligations for reuse across worlds.
   They check 9 and 11 symbolic turns, including name resolution, dispatch,
   the comparison's body and the exact effect on the type store. Recheck
   once for a changed site or prove those facts stable separately.
   [Example](Example.antt) checks the original world 217 (281 → 282 types),
   an already interned visit (282 → 282), and world 218 with an arbitrary
   `Main.unrelated`, arbitrary heap and one extra tuple type (282 → 283).
   The last family is constructed directly. We make no reachability claim.
3. Let n be the signed counter, t the accumulator word, f the head fuel
   and b the listener budget. One turn around the loop costs 15 fuel
   but 20 listener steps. The call to `>` spends its own copy of the
   remaining fuel. Take k = min(max(n, 0), floor(f/15), floor(b/20)).
   Decline at zero. [Across.skip](Across.antt) gives counter n − k, fuel
   f − 15k and accumulator (t + k(2n + 1 − k)/2) mod 2⁶⁴. Divide before
   wrapping. Keep the inputs to iteration k to reconstruct saved values.

[Across.replay](Across.antt) gives another implementation. In private,
set only counter, accumulator and fuel as if k − 1 iterations had run.
Execute one whole taken iteration in the original process. This produces
all saved values and interns the comparison type. **Only the composite
operation can be exposed.** On the first jump from the original process,
the private edit alone omits the type added by the first lookup.
`Across.wide` proves the product and sum before wrapping both fit an
unsigned 128-bit integer.

For the installed three-instruction caller, [Final.formula](Final.antt)
connects the ordinary four-step prologue, one maximal jump and the ordinary
finish to [Conclusion.complete](../base-methods/Conclusion.antt). For
every Int64 x and initial fuel F, put m = max(x, 0). At F ≥ 12 + 15m
the result is the signed word of m(m + 1)/2. Below that it is out of fuel.
The exact process has 280 type entries at F = 0–1, 281 at 2–6, and 282
thereafter. This starts after loading the definition. It excludes CLI I/O.

## Two ways to get the wrong answer

* Install `Base.:>(x::Int64, y::Int64) = false` after the sum. At fuel
  100, `s(1)` changes from 1 to 0. Turn 7 now enters body 168 instead of
  128. Install `= y < x` in a separate copy and **the same world number
  and body address** give 1. [Fail.refused](Fail.antt) rules out a
  20-step jump to **any** endpoint in the first changed history.
* [Observe](Observe.antt) proves the first comparison adds exactly one
  node. A five-instruction, well-formed IR program prints the type of
  `(true, 1)` and passes it to a foreign function returning its numerical
  handle. Both print `Tuple{Bool, Int64}`. Omitting the node changes the
  next line from 282 to 281. The binding satisfies the four checked
  foreign-call laws. This distinguishes the processes under the rule's
  quantifier over bindings. We have no such example for the stock CLI.

## What transferred

| Proof | New AnTT lines | Shortcut |
|---|---:|---|
| [Sum](Sum.antt), Example, Route, Final | 349 | Any number of complete iterations |
| [Early](Early.antt) for [early.jl](early.jl) | 132 | Same induction, stop before n = 1. Each iteration takes 26 steps and 21 fuel. The early return gives t. |
| [Tuple](Tuple.antt) for [pair.jl](pair.jl) | 140 | All Boolean pairs. Jump to the return of 2, 1 or nothing in 17, 40 or 58 steps, spending 12, 30 or 43 fuel. Reserve one for return. |

These are physical lines, including imports and comments. Another 470
cover Rule, Driver, Guard, Across and Frame, and 245 cover Fail, Observe and Pause.
This excludes the earlier base-methods proofs. The latter two loops have
safe shortcuts for every budget, with ordinary fallback. Only the sum has
a separate closed formula for every final outcome. The pair loop implements
[the search in row extra62](../base-methods/TABLE.md#L66). Base itself uses
recursion at length two. The three paths were supplied by hand. There is
no general loop recognizer or proved runtime invalidation scheme here.

The [measurements](bench/expected.tsv) exercise a Rattle prototype at a
known site. [Pause tests](bench/README.md#pause-and-resume) also compare
repeated jumps with the ordinary listener. They include the cache, which the [model omits](../../../../crates/verne/eval/src/process.rt#L213).
They measure statements, excluding formula arithmetic and guard costs.
The proofs cover the evaluator specification. The benchmark driver is
unproved and no shortcut was installed in Verne.
