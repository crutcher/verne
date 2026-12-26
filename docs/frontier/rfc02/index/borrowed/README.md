# A borrowed index in Rattle

The library reads numbered slots, the latest binding and all positions
for a key. The caller owns every buffer. Use `slot(items, i)` for a
declaration, module, event or body entry. It borrows the item at
zero-based position `i` or returns `None`.

## Looking up one binding

Take the event prefix visible at the chosen world.

1. Give each module and exact name pair a stable nonzero number. Write
   it in the key column for each real binding of that pair. Write zero
   for other events and for imports from NOWHERE. Keep one row per
   event, including repetitions. The payload of a `means` event is its
   meaning. The other rows use a dummy value.
2. Call `build(keys, table)` once. The table is a mutable slice of
   optional positions. To append a row, put its key and payload in
   the columns and call `insert(table, key, i)` with the old length
   `i`. Rebuild if the table grows or the visible prefix shrinks.
3. Call `binding(keys, table, items, key)` with this same prefix and
   the number of the pair. The result borrows the last matching item.
   In-range keys use one table read. A key beyond the table costs a
   scan. An empty table is valid. A missing payload yields `None`.

## Reading all positions

Use a separate key column and table for each grouping. For instance
intern `Catalog.subject` for names and reflection, `Catalog.edit` for
method edits and `Catalog.head` for dispatch. Retain markers here.
Use the full event list. The caller must make key equality agree with
the chosen grouping. The keys may repeat in any order.

* Call `history(keys, table, older)` once. Supply space in `older`
  for one optional position per row. This builds both the latest
  position table and a link from each row to the previous match.
  Large keys cost a prefix scan each time they occur outside the table.
* To append a key `k` at position `i`, write
  `older[i] = lookup(&keys[..i], table, k)` **before** calling
  `insert(table, k, i)`. Keep all earlier links.
* Give `bucket(keys, table, older, k, out)` a scratch buffer of at least
  `keys.len()` positions. If it returns `start`, then `out[start..]`
  holds exactly the matching positions in increasing order. A miss
  gives the empty suffix. Read the corresponding events with `slot`.
  For an old world `w`, take just positions below `w` for a prefix.
  Keep the rest for a suffix query.

## What the proofs cover

The contracts in [lookup.rt](src/lookup.rt) refer to the ordered
buckets and slots from the AnTT library. [The specification](specs/Lib.antt)
connects the loop to those buckets in `agrees`. Its `binding` theorem
identifies the resulting payload with `Globals.own` under `Aligned`.
Each row must match exactly when that event alone would supply a
meaning. Its `bucket` theorem recovers `Buckets.all` under `Encoded`.
The interner and the conversion of events to columns remain caller
obligations. Import resolution, method selection and caching are
covered in AnTT only.

The build loops establish `Indexed` and, for the full history, `History`
from arbitrary buffer contents. The `inserted` and `linked` lemmas
in [the proofs](proofs/Lib.antt) preserve these for one append.

Use `nice -n 19 ../check.sh --all` to check the sources. This needs a
built Rattle compiler, its standard sources and the matching x86 model.
It generates the call table in fresh space, checks the logic, imports
core contracts, then runs the compiler's theorem and typing checks for
this library. It leaves the outputs in a fresh directory under
`EVAL_WORK`. Allow about 2 GiB there per run. The proof relies on core
contracts and does not cover a linked executable.

## Timing

Run `nice -n 19 ./bench.sh` here. It compiles [the driver](src/main.rt)
with the same lookup source at `-O3` using the compiler's unproved quick
build. It checks against forward and backward scans. Cases include
duplicate keys, short and empty tables, incremental inserts and truncated
payloads. It checks counts and checksums and prints the raw nanoseconds
and the median time per operation.

The sizes are 100 and 10,000 rows. Each key occurs twice. Its later
position lies in the second half. The payload is the original position.
One warm-up precedes five samples. Each sample builds each kind of
index over two million rows in total and times four million queries
of each kind. The queries repeat a fixed permutation of the table
numbers. Half hit. All keys fit. Each `binding` hit contributes the
last position to the sum. Each `bucket` hit writes and sums both
positions. Buffers are reused. The times exclude interning and all
other work of an engine move.
