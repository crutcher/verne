# Short checks for a long Julia call

**One of 20 on the [new draw](lot.txt).** The script proved
`fldmod(Int64, Int64)` with 57 intermediate state equalities
([results](blind.tsv)). For ordinary signed inputs this gives the floor
quotient and modulus. A zero divisor or dividing the smallest integer
by −1 raises `DivideError`. The two other checked paths, for `⊇` and
`⊈`, still need bounds on their loops.

The earlier draws give [5 of 20](first.tsv) and [8 of 20](second.tsv).
Four calls on the second draw got past a division and gained a theorem.
Turning off checkpoints kept all four. Turning off operand inspection
lost all four. The checkpoints made the individual kernel tasks smaller
but increased the total work on those calls.

## Repeat the tables

Run these commands in [unknown-inputs](..), with the [usual tools](../README.md#run-it).
Set `EVAL_WORK` to an existing scratch directory. Each command prints the
location of its table, diagnostics and generated proofs.

```sh
nice -n 19 bun blind-20/count.ts --split first
nice -n 19 bun blind-20/count.ts --split second
nice -n 19 bun blind-20/count.ts --split blind
nice -n 19 bash split-scan/check.sh
```

The first two use [the first draw](../next-method/lot.txt) and
[the second](../blind-20/lot.txt). The third uses seed 20261229.
To repeat the draw, run `nice -n 19 bash split-scan/draw.sh | diff -u split-scan/lot.txt -`.
It keeps the same input pool and work test. It skips the 61 earlier names
and later occurrences of a name in the new list. The rank counts skipped
tickets too. On December 27 UTC the scripts were frozen at 06:37:37
(`8e63b89c7`), the list committed at 06:51:35 (`f8b6a1e86`) and the
single run started at 06:51:36.

Each method gets 600 seconds for export, discovery and proof together.
One export can run while another method uses AnTT. The clock excludes
waiting in line for the checker. All six probes must survive export.
The script checks dispatch at the requested event and the path proof.
Only a checked [whole call](../next-method/whole.ts) counts. A loop
without enough fuel, a prefix or an answer to the probes falls short.
The checked pieces column counts intermediate state equalities in an
accepted path proof. It can be positive when the whole call fails.

## How the checks fit together

Use `--split-scan` with `--batch-tests`. On an ordinary call the probe
can stop after 32 moves in a batch. [Segments](../src/Segments.antt) prints the
active frames with references to methods in place of bodies. The
generator reconstructs the stack over the caller. It gives that state
a shut definition and checks an equality for the moves that reach it.
The next piece opens the neighbouring states. [Paths.charge](../src/Paths.antt)
combines the equalities with the rest of the proof and adds the move
counts. Neither the printed stack nor the choice of body is trusted.

A division may throw inside a single move. Inspect the operands before
asking for its result. On success replay must show that the move gives
the requested word. On failure replay must show the exact exception
and the effect of the next move. The caller sees the state just before
unwinding. Repeated tests can use a previous decision on that path.
Only an identical substituted condition qualifies.

Checkpoints cover ordinary frames before heap changes. Stack handlers,
generated bodies without a recorded method, windows and loop heads with
unknown cells do not have this reconstruction rule. These scans still
check for division. Another test or a floating-point operation can start
a new batch, so a single proof can cover more than 32 moves. The separate
converse for top-level word results rejoins the pieces. The limits on moves
between events, depth, queries and checker steps still apply.

[History](../src/History.antt) can record cells with tuples and memory
references. A field that names an earlier allocation uses the name the
maker supplied during replay. Writes to these general objects and
arbitrary memory operations are outside the rule. An exception can
contain a symbol or a literal reference into the image. The reference
identifies the object. Its contents require a separate lookup.

The last command checks small examples of division, nested allocations,
a string in an exception and a fresh array header. All statements concern
the definition on the exported image. Export and lowering are trusted.
Missing methods can change dispatch, even with the
[additional paths](../../definition/tools/README.md#calls-outside-a-trace).
