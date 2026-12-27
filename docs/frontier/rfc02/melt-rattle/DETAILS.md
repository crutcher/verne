# The earlier word printer

This experiment turns the word operations of a residual Julia program into
Rattle. Each function returns a move count and enough words to recover
the entire state. Its contract compares that result with the graph
interpreter. A caller can use even a short prefix of a loop.

## Run from the repository root

This page covers the eight scalar kernels. Run this earlier experiment
on the engines-fast tree with `melt`, `melt-proof`, `melt-sink` and
`melt-rattle` present. For the 35 wide graphs see [README.md](README.md).

Use the project's Linux x86-64 toolchain, Bun and Bazel. Set `EVAL_WORK`
to a writable scratch directory. Use absolute paths for tool locations.
The default `RATTLE` is a checkout beside the main checkout of this
repository. The default `ANTT` is the executable
in the installed 3237c149 toolchain. Both can be set in the environment.

```sh
nice -n 19 docs/frontier/rfc02/melt-rattle/scalar.sh
```

No saved terms, graphs or binaries are needed. The command creates a new
directory under `EVAL_WORK`, prints its path and leaves the inputs, proof
projects, logs, profile and disassembly there. It rebuilds the terms from
the definition and the exported images in `unknown-inputs/src`. It checks
the graphs, generates the crates in scratch, compares the files byte for
byte with this directory, checks the image proofs, builds the linked
verdict and compares the executable's output with an interpreter. Pass
`--write` to generate the method crates, `calls` and `src/Trial.antt` in
place instead. The command runs the checks in either mode.

To include the old loop for comparison, set `KIT` to the Rattle kit
directory before running the command. This also needs the local Git tree
of `melt-sink` identified in [compare.sh](compare.sh). That script builds
the old example in scratch, outside the proof. Inspect `main::fast` in
`fast.asm` and the inlined sum in `calls::sample` in `kernels.asm`. Both
builds request `-O3`. For proof costs, pass the resulting `build.gz` to
`bun docs/frontier/rfc02/melt-rattle/costs.ts`. Use the first build of
a method. Bazel can skip actions it already has.

## Follow one result

In [sum/src/lib.rt](sum/src/lib.rt) the public function takes the remaining
move budget and the bit pattern of a Julia Int64. Both range over all
`u64` values. Dispatch has already cost one move. At block 3 the loop
needs 24 moves to take another trip. With 23 left and another trip
required it returns at block 3 with the current words. On the exit path
12 suffice. No jump is partly
charged. A driver can still spend the remaining budget on ordinary moves.

The result fields are the number of moves, the block number, then that
block's register words in order, padded to the largest block. Long tuples
are grouped. [rebuild](sum/specs/Lib.antt) loads the original allocation
count and heap from [Context](src/Words.antt), adds the returned registers,
and builds the state tree of the selected block. Context maps wire row
numbers to trees. Equality is required for every such context. Only the
rebuilt state and move count matter to the contract. The tests compare
every field, even padding.

For entry block `b`, registers `s`, budget `n` and program `p`, the
generated theorem `exact` turns the public postcondition into

```
exec p (suc n) n b s ≡ rebuild result context
```

The extra block is logical fuel. [Budget.stable](src/Budget.antt) shows
that more blocks cannot change the result once there are more blocks
than moves. Every jump in these programs has positive cost. Each helper
uses the original budget to account for the moves already spent. The
[loop invariant](sum/proofs/Invariants.antt) says that the answer from
the current registers, including that charge, still equals the answer
at entry. The remaining budget never exceeds the original and decreases
on each trip.

## What the printer has to get right

* [prepare.ts](prepare.ts) makes scratch copies for the original generators.
  [widen.ts](widen.ts) changes only the search for blocks. It cuts at
  backward jumps in a nested loop or a loop with a text comparison. It
  gives repeated numbers independent registers and keeps old bits as
  words. The original checker still has to accept every jump.
* [verify.ts](verify.ts) compares the wire headers with the table for the
  watched term and the quiet value. It feeds the same file to the checker and
  [wire.ts](wire.ts). [graph.ts](graph.ts) prints the arithmetic, trees
  used for comparison, branches and jumps directly as AnTT data.
  [select.ts](select.ts) separately proposes word operations.
  [specs.ts](specs.ts) proves a step equation against the data for
  each block. For example, [Compare.antt](Compare.antt) requires evidence
  that a word equality computes the scan on that particular tree.
* [generate.ts](generate.ts) prints each function, its proof obligations,
  witnesses, invariants and measures. A jump to the same block becomes a
  loop. In a two-block cycle it can put one block inside the other's loop.
  It checks both costs separately. The method list in
  [examples.ts](examples.ts) connects image names to crate names.
* [src/Print.antt](src/Print.antt) tries another route. Its single theorem
  covers the translation of scalar bodies to trees of conditionals.
  [src/Trial.antt](src/Trial.antt) applies it to all six sum blocks. The
  theorem ends at those trees. The per-program proofs reach the Rattle
  functions themselves.

## Where Julia enters the statement

[image.ts](image.ts) writes `melt-proof-julia/last/src/From*.antt` in
scratch. For each method, `dispatched` identifies the entry pattern with
the encoding of an actual dispatch for arbitrary arguments. The theorem
`from-image` uses [Image.replay](Image.antt), the checked graph and the
Rattle postcondition. The rebuilt state represents the state after exactly
the returned number of quiet moves, within budget.

[Join.joined](Join.antt) gives the general driver statement. Supply
a checked graph for the watched step, entry registers meeting its facts,
a guard whose hits match the input, and the function contract. It gives
both an exact prefix and the driver's `Same` result for a related initial
state and schedule. An oversized driver budget declines the shortcut.
There is no claim of progress or termination of the Julia program.

The proof starts at the exported images. It relies on lowering, export,
method selection and faithful serialization of the watched term. It also
relies on agreement between the bench decoder and the generated AnTT
data, including state rows, and on the checkers and build tools. The
image proof imports the same specifications under new module paths.
This experiment supplies a logical rebuild
and a driver theorem. There is no native driver installation here. The
printer supports the scalar operations and branch shapes in the examples.
It assumes an unchanged heap and allocation counter. The two heap-writing
methods and arbitrary control flow are outside its scope.
