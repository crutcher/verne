# Compile calls against the existing move

Keep one-evaluator as the reference. Generate ordinary Rattle functions
over borrowed, indexed data. **The 5 µs target remains open.** Even perfect
versions of the ten most frequent primitives cover at most 10.76% of
historical moves. Method selection matters more than the last few
nanoseconds of an integer operation.

**How sure each part is**

- **Proved:** the small piece in this folder ([README](README.md)), and nothing else here.
- **Measured:** the tables of section 1, on ten short programs with 43 moves in all; the
  times under B for the declaration index and the two caches, on experimental code
  without a proof; the times of the small piece in section 3. The scripts of these
  measurements aren't in this folder, except for the small piece's.
- **Guessed:** what each of the three designs costs to build and prove, when to choose A
  or C, and the whole table "Order of work". Nobody has built A or C. The budget
  of 2 µs per compiled move is a target. The best that was measured on a loop is 2.49 µs,
  on an interpreter with both caches warm.

## 1 · What costs time

Same ten programs, 43 quiet moves per engine. F1, F3 and F5 return 42,
copy a local and add two locals. L17, L27 and L44 swap locals, assign
in a branch and test nested conditions. D2, D4, D5 and D6 directly call
tuple, typeof, egal and getfield. Times are median process CPU µs/move
on loaded images. The last rows count each program once.

**all-by-script.** Heap, Rc and index are percentages of sampled
instruction pointers in allocator, reference-count and list lookup/update
symbols. Match counts source matches per move. End and judge are separate
inclusive CPU percentages for settling the move and choosing/checking
types. Do not add them to the samples. One new outer State per move.

| Program | Moves | µs | Heap | Rc | Index | Match | End | Judge |
|---|--:|--:|--:|--:|--:|--:|--:|--:|
| F1 | 2 | 161 | 5 | 35 | 40 | 10,691 | 0.4 | 96 |
| F3 | 4 | 82 | 9 | 30 | 43 | 5,395 | 0.6 | 94 |
| F5 | 9 | 985 | 29 | 27 | 6 | 42,490 | 0.1 | 97 |
| L17 | 11 | 77 | 6 | 28 | 47 | 4,048 | 0.7 | 93 |
| L27 | 7 | 107 | 4 | 30 | 48 | 6,329 | 0.5 | 94 |
| L44 | 6 | 118 | 4 | 27 | 45 | 7,380 | 0.4 | 95 |
| D2 | 1 | 3.5 | 10 | 37 | 37 | 224 | 6.8 | 0 |
| D4 | 1 | 3.3 | 6 | 35 | 45 | 215 | 6.7 | 0 |
| D5 | 1 | 3.9 | 13 | 34 | 34 | 245 | 5.3 | 0 |
| D6 | 1 | 3.9 | 8 | 35 | 33 | 250 | 4.9 | 0 |
| All | 43 | **275** | 23 | 27 | 16 | 13,010 | 0.2 | 96 |

**Fast one-evaluator.** Heap, release, list helpers and tag choice are
sample percentages. Release includes walking values to drop them.
Pack, judge (Choice and method filter) and type helpers are percentages
of labelled machine iterations. Across 43 moves, 387 of 430 top-level
state fields kept the same pointer.

| Program | µs | Heap | Release | List | Tag | Pack | Judge | Types |
|---|--:|--:|--:|--:|--:|--:|--:|--:|
| F1 | 613 | 17 | 24 | 3.3 | 2.0 | .26 | 57 | 21 |
| F3 | 360 | 16 | 25 | 3.1 | 3.2 | .44 | 49 | 18 |
| F5 | 11,864 | 16 | 28 | .2 | 3.6 | .01 | 25 | 67 |
| L17 | 211 | 13 | 23 | 5.4 | 2.5 | .78 | 32 | 12 |
| L27 | 250 | 15 | 23 | 6.1 | 1.8 | .64 | 40 | 15 |
| L44 | 291 | 14 | 21 | 5.5 | 1.9 | .59 | 44 | 16 |
| D2 | 204 | 17 | 30 | .3 | 3.3 | .69 | .7 | 7 |
| D4 | 202 | 20 | 28 | .6 | 2.4 | .73 | .7 | 2 |
| D5 | 230 | 16 | 30 | .8 | 1.8 | .65 | .6 | 1 |
| D6 | 270 | 17 | 29 | .2 | 1.5 | .54 | .5 | 9 |
| All | **2,701** | 16 | 28 | .5 | 3.5 | .06 | 26 | 63 |

Without F5 the means fall to 88 and 276 µs. F5 alone accounts for
2.68 million of 2.90 million machine iterations. Union flattening and
duplicate removal account for 1.09 million. Weight samples and regions
by CPU time, matches by moves, and labelled shares by iterations.

---

## 2 · Three ways to keep the contract

What follows is judgement, except where a time is given under B.

**A. Flat words and arenas.** Put a tag and payload in each small value.
Use handles for larger values. Separate immutable code and types from
mutable objects indexed by maker and ordinal. A primitive checks tags,
reserves space and changes cells. Keep short argument lists for sequential
reads and the input log in order. One relation expands every handle,
stack, heap entry in map order, published address and other state field.
It must determine one exact State. People write the arenas, relation,
bounds and reclamation proof. Prove lookup and update once. A script
emits decoders, operations and proofs through the verbs to the move.
A stale handle, erased name or reordered address assignment can break
the relation. Choose A if allocation and sharing still dominate B on
changing heaps.

**B. Generate ordinary Rattle functions. Choose this first.** Borrow
declarations, method bodies and large values. Model vectors of slots,
statements and declarations as lists. Keep short arguments and handler
chains as lists for head access. A script translates each definition
by cases. It passes borrowed fields to a direct worker for each primitive
and emits a theorem about the result and writes. Generate general cases
too. Check callee, world, operands and capacity before specializing.
Use explicit frames for deep calls. People write the models, access
functions and proofs for effects, dispatch and rollback. Compose through
`Step.move` and lift by `Prefix.advance`. Check every generated theorem.

Changing declaration lookup alone took **248 µs/move** with recursive
cloning, **198** with a borrowed walk and **188** with a vector. Without
F5 the times were **74, 23, 16**. All ten final states matched.

In unproved experiments on the indexed engine, a method cache gave
**206 µs cold, 3.14 warm** on the ten programs. On a 360-move addition
loop, global name search and copying events still took a third of warm
samples. Adding a binding cache cut warm cost from 7.94 to **2.88 µs**
in a paired run. Cold still took **24.70**. Index candidates before the
first call. Preserve order, removals and doubtful matches. Cache whole
choices by exact argument types, definitions and world. Reread mutable
cells after finding bindings.

**C. Restate the definition.** Use finite maps and steps returning a
result plus ordered writes. A primitive reads through prior writes
and emits only its effects. Keep ordered lists for event visibility
and handler unwinding. People specify how to apply writes, allocate,
fail and make requests. A script derives cases, an executor and
congruence proofs. Prove that applying writes and expanding maps
gives today's move even on throws and waits. Keep enough data to
recover duplicates and unsorted maps. Lookup equality alone loses
data observable to Report. Choose C if repeated effect proofs dominate
maintenance in B.

---

## 3 · The first piece and the remaining distance

The [piece](README.md) is a handwritten
example of B's output. A site fixes one instruction and frame layout.
Two integer words vary. Filling the result cell also advances the PC.
The model expands both PCs independently of the move. The runner meets
the unchanged `Report`. It must also advance at a ready site with positive
budget and empty log. The contract is no obstacle.

Ten call shapes took **3.93–5.80 ns** per completed move, or **208 million
moves/s** at equal weights. The nine the script completed took 914–5,662
times as long. It refused bitcast. No loading, guard search or following
return is included. Four extra one-method images let all four engines
take the same steps. Median CPU ns follow. Script and stackless-image
use an older State layout. The move theorem checks on both.

| Small image | Compiled | Script | Fast one | Stackless-image |
|---|---:|---:|---:|---:|
| isa | 4.49 | 3,914 | 277,270 | 56.8 |
| egal | 6.06 | 3,874 | 499,620 | 60.7 |
| tuple | 5.72 | 4,101 | 278,130 | 57.2 |
| and_int | 5.72 | 6,890 | 382,630 | 61.9 |

**Order of work.** These are conditional budgets for a mixed engine. No
step guarantees its slow share. Allow 2 µs per compiled move including
guards and cold lookups. Charge each remaining move 750 µs including
conversion. At slow fraction p the mean is 2 + 748p µs.

The names, shares and rates below are guesses, worked out from those two budgets.

| Next work | Compiled names targeted | Slow share | Moves/s |
|---|---:|---:|---:|
| Prove loading, control, frame and slot updates, calls and returns | 10 | 20% | 6,596 |
| Index definitions, cache dispatch, generate common scalar cases | 100 | 5% | 25,381 |
| Cover heap writes, exceptions, tasks and requests | 215 | 1% | 105,485 |
| Finish rare cases, all argument forms and all inputs | 310 | 0.4% | 200,321 |

Use one-evaluator for gaps. Prove both conversions preserve the whole
state. On a failed guard, discard staged writes and retry the same
input there. Its current proof allows fuel failure. Prove progress
with enough fuel, including wide numbers and deep calls. Report any
resource refusal separately. Preserve the 128 unwritten cases’ exact
behavior. Count only runs to budget, wait or ending. Test the whole
corpus cold and warm including conversion. Check each prefix of short
runs. At 2,701 µs per slow move even 0.12% misses the target. The
5 µs goal would put 56.9 million moves at 284 CPU seconds before I/O.
