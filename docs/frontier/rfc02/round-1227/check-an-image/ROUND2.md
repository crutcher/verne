# Five scripts get past a change of world

**Proved** — With tickets for the initial world, all five stop after seven
method entries. With a ticket per distinct dispatch tuple and world, all five
reach the expected exception. **Ran** — Of 403 tickets, **395 were already
used before statement two**. That includes the wrapper preparing the next
statement. The 87-byte script needs the most tickets. All 507 entries precede
its final `fieldtype` expression.

Repeat from the worktree root with
`nice -n 19 bash docs/frontier/rfc02/round-1227/check-an-image/round2/run.sh --no-cache`.
**Ran** — 65.45 s total, including 31.68 s reading and 15.24 s for the
uncached proof check. AnTT accepted 19 modules without holes.
Files below are in [docs/frontier/rfc02/round-1227/check-an-image/round2](./round2) unless qualified.

## Where the calls went

**Read** — Before testing, commit `490a5526d` selected the five shortest
`tests/conformance/run/*.jl` by bytes with a line starting `struct ` or
`mutable struct ` and no `print` or `show` anywhere. Break ties by filename
in byte order. This selects definitions without measuring printing.
I chose worlds because all five install methods. Three attempt writes,
but none needs mutable data from a previous call.

**Ran** — Each source matched the corrected archive input byte for byte.
Fresh Julia 1.14.0-rc1 rendered each caught error as its conformance file
specifies. Counts are per image. Bodies count distinct entered method events.

| Script | Source calls after struct | Entries / tickets / bodies | Reader, s | Guarded exception |
|---|---|---:|---:|---|
| C039 field_none_struct | E(), getproperty | 168 / 75 / 49 | 6.618 | FieldError E.x |
| C050 fieldtype_missing | fieldtype (builtin) | 507 / 91 / 54 | 6.360 | FieldError P.z |
| C137 setfield_missing | M(1), setproperty! | 227 / 79 / 52 | 6.473 | FieldError M.z |
| C136 setfield_immutable_missing | P(1), setproperty! | 227 / 79 / 52 | 5.697 | FieldError P.z |
| C135 setfield_immutable | P(1), setproperty! | 227 / 79 / 52 | 6.530 | ErrorException, immutable P |

[All dispatch tuples and counts](./round2/calls.tsv) cover the definition's
method entries, including the wrapper, Base and Prelude. Cells give
ticket@prefix×visits. The command emits order, winners and static arguments.
Builtins, intrinsics and statement thunks consume no tickets. Wall seconds
include fresh Julia startup, compilation, trace parsing, lowering, execution,
comparison and writing proofs. Trace discovery and AnTT checking are separate.

## What changed

**Ran** — The first missing call was `TypeVar(::Symbol)`, after declaring
the name and before publishing the type. Generating constructors calls
`Base._defaultctors` and `Prelude.lower`. C050 installs two and enters neither.
Its last operation is [a builtin](../../definition/src/Calls.antt#L368).

**Read** — A world here is a prefix of one image's event list.
`check.jl:90–159,241–313` pairs those prefixes with rc1 binding
partitions and method installation worlds. It checks each thunk's world and
code. It gives rc1 the receiver and argument types at that world, then
compares the winner, static arguments and lowered code. `World.antt:39–90`
admits only matching positive answers. The control gives the same guard
just the initial prefix.

**Proved** — On each unchanged image the generated `ProofC*.antt` module
checks both runs, including ticket order and thunk positions (`Order.antt`).
The guard reaches the expected type and field or exact error message
without host requests. Six extra queries against
the final tables change from no method to the new winner across installation.
**Ran** — rc1 agrees on all six. In C050 the witnesses are `P(::Int64,::Int64)`
at prefix 255 and `P(::Bool,::Int64)` at 256.

After publication, ask at the preceding world whether Main defines the type
name. **Ran** — rc1 says yes on all five. **Proved** — The definition says no.
This extra probe exhibits a [deliberate difference](../../definition/DECISIONS.md#L30).
Trust remains in rc1, the reader, primitives and Prelude. Method replacement,
historical global reads and arbitrary starting heaps remain outside coverage.

**Ran** — Dropping world would save just 20 of 403 tickets for 1,356 entries.
C136 and C137 have byte-identical numeric ticket lists for different types.
**Guess** — Keep per-world dispatch. Start with the 259 body checks across
images and share unchanged Base methods in a verified environment. Ticket
numbers alone cannot identify that environment.
