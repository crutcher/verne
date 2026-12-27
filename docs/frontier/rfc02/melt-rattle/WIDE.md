# How the wide printer works

[README.md](README.md) has the question, the answer and its limits.

The printer handles **25 of 25** accepted graphs from the [blind draw](../melt-proved/TABLES.md#blind-draw)
and **10 of 10** controls, including `two_boxes` and `per_round`.
The [table](TABLES.md) gives every method and the first reason the old printer stopped.
Of the original 30 blind methods, five had only partial graphs. They stay outside the 25.

## Repeat the experiment

Use Linux x86-64, Bun, Bazel, the project's Rattle checkout and AnTT toolchain,
and a writable scratch directory named by `EVAL_WORK`. The local Git object
`cf148c7f598e0d1be55e5b7473835673c63d2b7a` from `rfc02/engines-fast` supplies
the evaluator, definition and exported images of the original experiment.
The script uses a private archive of that revision and overlays the melt directories.
It reads no other worktree. Set `RATTLE` and `ANTT` if they are outside their usual locations.

```sh
nice -n 19 docs/frontier/rfc02/melt-rattle/run.sh
```

[run.sh](run.sh) prints the scratch path. It rebuilds the Core step, encodes the inputs,
checks the graphs, repeats the [original baseline](before.tsv), generates the crates,
builds them and their caller, runs the comparisons and checks the rejection diagnostics.
Bazel and AnTT can reuse their ordinary caches. The command checks both tables against
the files here. No saved graph, generated method crate or Julia process is needed.

To inspect a result, go to `repo/docs/frontier/rfc02/melt-rattle` under the printed path.
`blind6/src/lib.rt` is the function for `add_to!`. The number is its original row.
Look in `controls6` for `per_round`, `controls8` for `two_boxes`, and `paths*/src/lib.rt`
for the functions they call. The scratch root holds `blind6.wire`, its `.trials` file,
`table.md`, `build.gz` and the expected failures in `disputed.log`.

## What the function promises

For the decoded graph `p`, its first block `b`, **every** input register frame `s`
and **every** 64-bit move budget `n`, the answer is

```antt
exec p (suc n) n b s
```

This is [the graph interpreter's result](../melt-proof/src/Residual.antt).
It includes the move count and the whole reconstructed state, including memory.
There is no precondition on the call. The budget starts at method entry after dispatch.
A graph can hand the state back just before a return or throw. It can also stop on a
guard or a short budget. The loop retains the incoming frame until the jump commits.
Even a failed lookup after several successful instructions returns the old state.

### One graph at the boundary

[draw.ts](draw.ts) reuses the wide specialiser and the saved selection.
[paths.ts](paths.ts) reads only enough of the wire rows to choose the instruction
sequences. It generates a Rattle type for the operands of each sequence and direct
calls for the continuation of each instruction. There are 29 distinct block bodies
when grouped by opcode and branch shape, with 217 distinct tails including the roots.
The code for a store calls the `Put` shortcut. The code for a guard checks its whole
answer. Operands, register indices, jump destinations, facts and state trees come
from the decoded program at load time.

[methods.ts](methods.ts) gives each method a block layout, a dispatch over its own
sequences, a loader and a budgeted loop. The loader calls the
[proved checker](../melt-proof/checker/src/lib.rt) on the same blocks it binds.
Each binding either fails or has exactly the original instruction tree as its
mathematical value. A successful load therefore has the original program as its
value, with `Checked` for that program. A printer that chooses the wrong shape
can cause a load failure. The trial requires a successful load for every counted method.

[Link.antt](frames/specs/Link.antt) combines the loader and call contracts.
The equality above needs no facts about the arguments. To infer that these are
also moves of the supplied Core step, the entry registers must satisfy the first
block's facts. This includes the heap rows that the graph uses.

### Registers and memory

The original [word printer](DETAILS.md) expected one tree register for the unchanged heap and no block
premises. Seventeen blind graphs first failed the register check and eight first failed
the premises check. The wide printer keeps arbitrary natural numbers and trees.
[frames](frames/src/lib.rt) overlays temporary writes on the incoming registers.
It evaluates every argument of a jump in that same frame before replacing it.
A tree can carry a caller, a closure or a new heap. Two references to one vector
can therefore see the same update. [Drive.antt](frames/specs/Drive.antt) proves
the loop rule even for a missing target or a zero-cost jump.

## What was checked

* [trials.ts](trials.ts) uses eight inputs per blind method and 32 per control,
  with fresh entries and empty caller stacks. Each graph move is compared with
  the direct Core step. [The compiled caller](harness.ts) compares the count
  and the entire state with those traces at zero, one, halfway, around the handoff,
  on both sides of every heap change and at the largest budget. Repeated budgets
  count once. Three inputs pass the same vector twice to `add_to!`.
* [changes.ts](changes.ts) makes two statements about each of 23 opcodes,
  one about loading and one about running. Each pair is restricted to that opcode.
  The unchanged statements must build. Changing one instruction in the claimed
  graph must leave a proof goal for each statement. The script checks the exact
  names and diagnostics. These are claims about the same executable code.

## Limits

The new functions operate on graph registers. The proof starts at the decoded
graph. Identifying the Julia method, producing the image and encoding the Core step,
reading the wire bytes and binding actual Julia arguments to entry registers
remain trusted. The wide run uses the plain step. It supplies no driver that
detects pauses, and no dispatch proof from a Julia image. The original eight
word kernels and their separate image proofs are described in [DETAILS.md](DETAILS.md).

The [entry binder](../melt-proved/run.ts) limits affected vector stores to twelve
physical cells. A graph need not make progress. The experiments establish no speed
claim. These functions still pass trees and use arbitrary-precision arithmetic.
The code and proofs rely on the Rattle toolchain, AnTT and its native extensions.
