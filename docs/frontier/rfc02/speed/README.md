# One compiled Julia statement

This is a small experiment in compiling calls to ordinary Rattle code.
It belongs to a comparison of three designs for a fast complete
interpreter ([DESIGN.md](DESIGN.md)). It starts at an already decoded call. It executes one statement, writes
its result and advances the program counter to the return.

From the checkout root on x86-64 Linux, with Bun and the repository's
Bazel and Rattle toolchain, run

```sh
nice -n 19 bun docs/frontier/rfc02/speed/check.ts
```

This builds the library and benchmark with proof checking enabled. It
runs the checks and prints minimum, median and maximum CPU nanoseconds
per move. Add `--raw` to print every batch. No Julia process, fixture
generator or old checkout is needed.

## What the state represents

The site fixes the image, frame layout and instruction. Two live words
encode Int64 operands. The optional result cell encodes both the SSA
write and the change of PC. The model in [specs/Lib.antt](specs/Lib.antt)
expands these fields to the entire state, including the unchanged data.
The model specifies both PCs independently of the definition's move.

| Site | Call |
|---|---|
| getfield | First field of the pair (x, y) |
| isa | x against Any |
| egal | Identity of x and y |
| tuple | Pair of x and y |
| bitcast | Bits of x as UInt64 |
| typeassert | x against Int64 |
| and_int | Bitwise AND of x and y |
| typeof | Type of x |
| getglobal | Int in Core |
| apply_type | Tuple applied to Int64 |

The first ten rows use one fixed image. The equality and AND rows start
at PC 2 of lowered methods, with the callee in SSA 1. The other eight
use two-statement test frames. Four extra rows with a `small_` prefix
use separate one-method images for comparison with a compact engine.
Some results are constant because the site fixes the types and literals.

[Steps.antt](proofs/Steps.antt) reduces the original `Step.move` on
each frame with arbitrary operand words and callers. The executable
model has a single frame. [run](src/lib.rt) satisfies the original
[Prefix.Report](../stackless/basis/src/Prefix.antt) on every represented
input. A separate contract requires one move at a ready site given an
empty log and positive budget. An explicit quiet input on thread zero
also works. Other inputs or a filled cell stop before consuming a move.
With budget left after one statement the return is uncovered.

## What the clock measures

The [benchmark](bench/src/main.rt) checks refusals, budget boundaries
and high bits first. Each row warms up for 10,000 moves and then records
nine batches of a million moves using the Linux process CPU clock. It
resets the cell, calls the runner through an opaque input and checks
the count, reason and value inside the loop. Two rows also run the
current stackless engine from the same method frames, resetting the PC
and SSA cell each time. The clock and harness are trusted.

This measures hot, repeated calls. The site bodies are handwritten
examples of the output a generator could produce. There is no general
loader, site selection, dispatch search, heap mutation, return or next
move here. No timing includes the cost of finding such sites in a
program. The proofs refer to the written definition and its judge.
They do not establish agreement with an external Julia implementation.
