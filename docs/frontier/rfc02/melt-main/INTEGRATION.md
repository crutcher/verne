# Entry and return to Verne

## The live state

The target is `s_listen_with` in `crates/verne/eval/src/eval_ir.rt` at the
revision being quoted. See `EvalIr.antt` at the same commit for the model.
Try the shortcut at the top of the positive-budget loop. On a miss take
the ordinary turn. A hit installs the entire successor and spends the
reported positive count, provided it fits the remaining budget. Reject an
overrun. A smaller count paired with the same state would be unsound.

The guard checks the initial trace. `Budget.Silent` rules out a stop,
request or buffered event at each successor along a hit.
No foreign service runs in it. The last pc of each example belongs to
the listener, which can return to an arbitrary caller. With zero
activation fuel, a canonical move stops. The row cannot count that move.
The graph work limit and listener turn budget are separate. No
interruption inside a hit is modelled.

## What changes at entry

In the five old graphs the quiet tree fixes the limit, outer thunk and
whole optional body list. Block zero fixes the rest of `going s` apart
from fuel and argument words. For the original singleton increment and
sum that means code 1, pc 1, a self with declaration 500, blank locals and
SSA, no statics, frame world 1, no caller or request. The process has a
single Main binding, no Base globals, empty trace, empty type, method
and heap data, both world fields 1, no internal bodies or user modules,
current module 0 and empty naming state. See [Landings](Landings.antt),
[Inputs](Inputs.antt) and [Slice](Slice.antt). The old loaded increment
fixes a different whole tree. Even there the Base store is a sample.

The new [compiler input](open.ts) has a private version of those
constants. The entry guard never compares a live process to that tree.
[Transfer](transfer.ts) checks this separation at every pc. These are
the dependencies for the two scalar graphs.

| Part | What the proof uses |
| --- | --- |
| Limit, outer code, bodies | A present table and the selected **statement prefix**. The limit, all other bodies and all metadata are free. For a positive code the top thunk is free too. |
| `code`, `pc`, `fuel` | Select by the actual code, enter at pc 1 and pass fuel in a register. The graph tests and decrements it. |
| Frame | Exact list dimensions and a defined `Int64` in slot 2. Slot 1 (self), the old local and all old SSA values pass as unexamined cells. The method overwrites or preserves them. Static parameters stay in place. |
| Globals | `f` reads `Main.+` at pc 1. `s` reads `Main.<`, `Main.+` and `Main.-` at pcs 3, 7 and 12. Require the results of `read_global`, including function IDs and names. In the main revision these are `+` 45, `<` 61 and `-` 46. |
| Worlds and type data | The operands are integers. `may_take` is false, so `s_builtin` bypasses the method probe. Frame world, latest and Base worlds, type stores, declarations, method table, type variables, type names and wrappers are free. The implementation's dispatch cache is outside the model. |
| Rest of `Process` | Empty trace. Globals matter only through the lookups above. Static Base names win for these operators when Main has no binding. No other restriction on Base bindings, internal optional bodies, heap, naming state, modules or current module. |
| Stack and request | No pending request. All suspended frames, destinations and saved fuel are free. |

All four examples start with a defined argument, fresh results, no statics,
no request and an empty trace in these runs. There are 23 prelude bodies
and 11 Base globals. The actual observations in file order are below.
The files exercise both a changed position and a changed caller.

| File | Codes of `f,s,v` | Frame and latest world | Main globals | Bodies | Callers | Heap at `v`, tuple / vector |
| --- | --- | ---: | ---: | ---: | ---: | ---: |
| plain | 24, 25, 26 | 38 | 6 | 26 | 1 | 0 / 2 |
| extra | 26, 27, 28 | 41 | 10 | 28 | 1 | 1 / 3 |
| nested | 27, 28, 29 | 45 | 11 | 30 | 2 | 0 / 2 |

Base world is 32. At the three main-revision sum entries the type
stores have 102, 109 and 114 nodes. There are 189, 191 and 193
declarations. The two numbers need no comparison.

## What to count

Use one comparison per logical field, tag with its payload shape, or
whole resolved function value. Count one statement with all operands
as one value. These counts describe a runtime with lengths available.
They exclude the work of finding a value, decoding a list, or copying
an opaque register. The AnTT list patterns also walk the lists.

* Six common tests are code index, pc, absent request, empty trace,
  slot count and SSA count. Then check the shape of the argument
  in slot 2. For a tuple check the outer three-tuple and each of its
  three integer tags. For a vector check the reference with its type
  ID, successful `parts` with size 3, successful `slots` and the
  three assigned integer tags. None of the element words are compared
  to constants.
* Count each distinct Main result once at entry. The sum checks all
  three even when a particular input takes zero trips. The two collection
  loops read `Main.+` at pc 14. Base's `iterate`, `===` and `!` and
  Core's `getfield` are fixed by this evaluator. A built-in tuple or
  vector receiver does not trigger user dispatch. On the vector revision
  `+` has ID 51.
* `Lift.select` takes the selected body's statement prefix. In a cold
  lookup compare this once. The measured replay finds the selected body
  using the session's code and checks its displayed prefix. The graph
  ends before the final statement, which is outside this comparison.

| Graph | Slots / SSA | Prefix | Argument tests | Main results | Warm total | Cold total | Natural / opaque registers at entry |
| --- | ---: | ---: | ---: | ---: | ---: | ---: | ---: |
| Increment | 2 / 4 | 3 | 1 | 1 | 8 | 11 | 2 / 5 |
| Countdown | 3 / 18 | 17 | 1 | 3 | 10 | 27 | 2 / 20 |
| Tuple | 5 / 23 | 22 | 4 | 1 | 11 | 33 | 4 / 27 |
| Vector | 5 / 23 | 22 | 6 | 1 | 13 | 35 | 4 / 27 |

Warm means the code fact is available, excluding any cache-key
comparison. Cold adds the prefix. The successful matchers themselves
call `Lift.same` **4, 8, 4 and 6 times** respectively. That counts two
numeric comparisons for code and pc, two per operator (function ID
and single name byte), and two more for vector type and size. It
excludes constructor matches, list traversal and lookup internals.

A name lookup costs more than its one answer. None of these Main tables
binds the three operators.
`process::find` therefore visits 6, 10 and 11 names per lookup, or
18, 30 and 33 for the countdown. Each comparison may inspect several
bytes. The extra diagnostic reads in [session.rt](session.rt) are
outside the guard.

## A possible stamp

A code snapshot plus body index could certify the prefix once. A stamp
for the selected prefix and the one or three resolved bindings could
replace both that cold comparison and repeated Main scans with one
stamp comparison. With a separate code-index check, that would leave
8, 8, 11 and 13 logical checks respectively, counting the stamp itself.
Such a stamp must be tied to this evaluator and representation. Invalidate
it on replacement of the selected code or any relevant change in binding,
including shadowing or a write. Unrelated definitions need not change
it. A hash alone needs equality confirmation.

For the vector, follow its own reference each time. `Vector.antt` and
`TransferVector` require `parts heap addr = some (mem, 3)` and a memory
whose first three cells hold the input words. A stamp covering that
vector and its memory could replace shape checks only if every aliasing
write also updates it. Still load the words, or validate any cached
words. Neither global world nor table length certifies that. These are
design options. There is no stamp implementation or proof here.

## Still outside the evaluator

The generated `Open*` matchers are AnTT functions. A deployed Rattle
version would have to implement code selection, the guard, register
operations and reconstruction with the same contracts, including
conversion of counts and preservation of the host binding. The wire
reader must deliver the step, quiet tree and program in the theorem.
The experiment performs the comparisons offline.
