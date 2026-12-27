# Agreement for every client of a fixed overload

For nested conditionals and the rewrite checker, see [the second round](FLOW.md).
The command below checks both rounds.

Run this from the repository root with the toolchains in the
[parent README](../README.md), GNU sed, patch and an absolute scratch
directory in `EVAL_WORK`. Only Julia rc1 is needed.

```sh
nice -n 19 bash docs/frontier/rfc02/round-1227/every-client/all/check.sh
```

The command exports a library and checks the project with caching off.
AnTT uses its native natural number, character and string extensions.
Pass the absolute image directory printed by a previous run
as the optional argument to reuse the export. Look in the printed project
directory for the fully assembled AnTT sources. In particular, check
`src/Every.antt` and `src/Both.antt`.

To isolate why the original export does not suffice, use the following
separate diagnostic. It exports just `calls.jl` and asks AnTT to compute
the ending of `string(0)`. Look for an uncaught exception of type 59
with function 146 and argument types 21 and 18. This option reports the
normal form. It does not run the agreement proof.

```sh
nice -n 19 bash docs/frontier/rfc02/round-1227/every-client/all/check.sh --narrow
```

## Statement

[Client](Client.antt) specifies one untyped top-level thunk. Initialize
slot 1 with any Int64, execute a finite list of the following operations
and return slot 1. Integers are bit patterns below 2^64. Addition wraps.

| Operation | Meaning |
| --- | --- |
| bump | `x = Main.pick(x)` |
| reset b | `x = Main.pick(b)` for a literal Boolean |
| add n | `x = Base.:+(x, n)` |
| say | `Base.println(x)` |

Use a word for every Julia integer literal. The formal `add` operation
takes any natural number as the bit field of its literal. Agreement
extends to these inputs too, even outside the Julia range.

[Every.program](Every.antt) covers every such list with at most one
`say`. The print can come anywhere. No proof about the program is an
input. [Both.Agrees](Both.antt) requires successful translation and
completion on both specifications. It gives the returned value, exact
output events and the equality after forgetting write boundaries.

[Both.all](Both.antt) allows any number of prints given a certificate
indexed by the sequence of printed words. Each entry must restore every
caller and give the next heap. [Lines](Lines.antt) supplies one for the
sequence 42 then 99. [Both.engines](Both.antt) carries the output and
normal ending to ready definition engines. Their public observation
discards the return value.

[Both.methods](Both.antt) checks the identity of the selected methods
even where their results coincide. For the specific and
fallback cases, the evaluator enters code numbers 38 and 39, one above
the body indices. The definition enters frames for objects `start 3`
and `start 221`. Their additions are at event positions 362 and 508
in this export.

## How the proof works

* [Evaluator](Evaluator.antt) starts after the pinned evaluator parses
  and installs the declarations of [calls.jl](../calls.jl). A bit tells
  which of two type stores the process has. `one` checks the actual step
  on both. `rest` inducts on the remaining code with arbitrary foreign
  state, trace and prior SSA values.
* [Definition](Definition.antt) enters a top-level frame as in
  `from-text/src/Front.antt`. To use the same instruction twice, at
  dispatch and on return, `fetch` and `save` share one cursor fact.
  A silent instruction leaves the current heap alone. `shift` and
  `chain` concatenate conversations under a history-independent host.
* [Spell](digits/Spell.antt) names the entire state that has to be
  recovered at the return from `string`. There is a suspended caller
  and a fresh empty vector allocated on the keyword path. The statement
  includes a fresh string object holding the computed bytes.
* [The staging script](digits/install.sh) specializes the existing
  `docs/frontier/rfc02/fast-paths/src` decimal proofs in scratch space.
  It gives them this stronger destination, the caller, the accepting
  host, the bindings of the digit table and `getindex` in this image,
  and two updated move counts. The proof still checks both signs and
  every width. The first 138 moves after entry include entering
  `string`, replacing the single entry move in the old proof.
* [Stream](digits/Stream.antt) proves that packing and unpacking gives
  back the decimal bytes. [lengths.sh](digits/lengths.sh) emits the same
  proof at lengths 1 through 21. This bound comes from the evaluator's
  20 decimal steps and a possible sign. The bytes stay symbolic.
  `Outside.asking` checks the pending request again. The equality of
  the two reads lets execution resume. [sends](digits/finish.inc)
  checks the rest of printing through the return to the caller.
* [Bound](Bound.antt) proves the same result with a budget independent
  of the input and any proofs. The largest writer case takes 6,386
  moves. Sign, estimation, width lookup and entry add 1,478. Zero takes
  1,397 instead of those two stages. Add 781 moves through output and
  return, and one for the client to enter `println`. Once the state has
  an ending, the extra moves leave both the state and the trace alone.

## What if the table changes?

[Worlds](Worlds.antt) checks the two lookup functions. At the old age,
`frozen` specializes the evaluator's `world-frame-all` to the second
type store. It covers any call type and any later entries. On the
definition side, `fixed` covers the four top-level queries in this
image under an arbitrary suffix of events. Keep the types and global
bindings fixed. These statements concern selection with given lookup
types. They do not cover every call within Base.

After a Boolean call the evaluator already has the needed tuple.
`installed` checks two more calls to `define_defs`. The entries
have successive minimum worlds. The definition lookup in `refreshed`
takes a matching event list supplied by hand. It has an addition, a
removal and a second addition. The two components of `ambiguous` ask
about overlapping binary methods. Both proofs stop before executing bodies
or constructing an error message.

[Replacement.again](Replacement.antt) checks `Define.replaced` directly.
For the indicated three-event suffix it reports the addition already
removed as well as the live addition. This is an event accounting
problem. `Choice.removed` and `Choice.among` use membership when
looking up a winner.

## Inputs and limits

[check.sh](check.sh) uses `../stage.ts --specs` for the evaluator at
`512cc8b03`, the original setup, and the earlier file's unfolding
list and declaration bytes. [port.patch](port.patch) updates the old
translator for this version of the IR. It rejects user modules in
global operands and method shapes with static parameters.
[translation.inc](translation.inc) is appended in the same module
to use its private statement traversal. The client defines no methods.

The old translator lacks the `user` case and the extra operand list of
`define_method` at this revision. See `crates/verne/ir/specs/Lib.antt`
lines 27 and 85 at the pinned commit. The patch leaves the refusal to
redefine an existing binding intact.

The definition image comes from `calls.jl` plus the existing nine
`fast-paths/digits.jl` probes under unused names. These additional
roots are only on the definition side. They make more Base methods
available. The digest ignores checkout paths in two comments. AnTT
reads the unmodified export. No probe's expected result enters the proof.

The bridge fixes the declaration environments, one thread and a host
that accepts every write. It does not establish client parsing or lowering,
agreement of generated Rattle types, correct export, correctness of
the binary, or fidelity of either specification to Julia. Calls cannot
install methods. There is no bound on the number of client instructions
in the mathematical specifications. A configured executable has limits.
