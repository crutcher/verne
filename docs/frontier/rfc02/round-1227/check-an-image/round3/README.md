# Read a library once and check its use in 100 Julia images

From the root of this worktree run

```sh
nice -n 19 bash docs/frontier/rfc02/round-1227/check-an-image/round3/run.sh --no-cache
```

Leave off the flag for a warm run. The flag applies both to the normal
forms used for reading and to the final proofs. Use a private writable
`EVAL_WORK` outside the repository. The first line gives a new directory
there. The inputs are the local corrected yardstick archive under
`/opt/verne-yardstick/corrected` (override with `YARD`). The
Rattle checkout defaults to `~/src/crutcher/rattle` (override with
`RATTLE`). See `../env.sh` for the exact Julia 1.14.0-rc1 and AnTT tools.
Use Bash, GNU coreutils and git. Nothing is installed. Scripts run real
programs and require trusted local inputs.

Expect the complete run to take several minutes. Each Julia or AnTT
invocation has a timeout. Three single-threaded readers work in parallel
on distinct projects. Proofs check in groups of eight with two threads.
A failed command or an incomplete normal form stops the experiment.

## How to read the result

The names below are relative to the printed scratch directory. The
small per-program table `results.tsv` is also in this folder.

* `selected` must match `sample.tsv`. It has the ID, prior move count
  and yardstick name. See `select.sh` for the entire source filter.
  Odd ranks train the first library. Even ranks are held out. A dash
  in the final column means no miss, or a training row. A zero in
  `omitted` means no body needed removal.
* `raw/D0892/reference`, for example, comes from the untouched
  documentation input in a new Julia process. A diagnostic is a failure.
  The `trace` alongside it is the normal form of `Trace.observe` on
  the actual image. This gives the initial definitions and heap,
  entered methods, fixed arguments and top-level thunks. It proposes
  tickets. The guarded proof checks which choices are allowed.
* `answers.tsv` gives every reflected dispatch tuple and its ordered
  static arguments. `bodies.tsv` gives signatures, slots, arities and
  code sizes. `links.tsv` connects a program, choice or fit, local
  world prefix and event to the two indexes. Join on integer IDs
  within a single run. Some reflected answers, including the compiler
  itself, have no corresponding entered body. The printed forms are
  for inspection. The checker uses live objects.
* `held.tsv` gives the first missing fact before any additions from
  the other half. `counts.tsv` counts method entries with repetitions
  and distinct local tickets separately. `summary` counts a library
  question as reused if its certificate ID occurred among the training
  choices. It counts the two program-owned questions to library
  methods separately in the shared-only line.
* `groups/batch*/src/ProofD*.antt` gives executable claims for each
  image. `label`, `no_throw` and `no_exit` check the complete exported
  outcome lists. `result` checks replay using only the specified
  tickets. Where present, use `checked` and `without_stale_code` for
  the image with the obsolete prelude body removed. The original
  replay is checked alongside it. Each group's `check` is AnTT's log.

## What makes a ticket transferable

An event index has meaning only in its own image. For example, compare
D0892 and D0263 in `links.tsv`. A Julia method can change numbers even
though its code and the answer to dispatch are unchanged. The reader
does the following.

1. Load the project's Prelude, display helpers and a specified inference
   adapter. Pin Julia's world before any program wrapper exists.
   `Source.jl` independently parses and lowers the source. It builds
   a separate function for each image's `Main.t001`. Only that entry
   and its singleton type get a fresh name. The reader never invokes
   these functions.
2. `Read.jl` decodes AnTT terms with selected routines from the project's
   independent `tools/readback.jl` and the round-two reader. No exporter
   or toy interpreter runs in this process. `Environment.jl` resolves
   module paths, declarations, aliases, global values and direct
   references. It checks the identities of array roots, storage,
   offsets, sizes and contents for the printing tables. Type variables
   of declarations, named aliases and methods must map both ways.
3. `Check.jl` asks Julia for a unique covering winner at the pinned
   world, keyed by the tuple of dispatch types including the receiver.
   It saves each Method's uncompressed code and signature variables.
   Each local encoding must agree on name, home, signature, static
   parameters, generator if any, slots, executable statements and
   arity. Signature-only entries get no permission to run. Explicit
   invoke is limited to a closed requested signature with no static
   answers. Validate both the requested winner and applicability to
   the actual tuple. A match on argument types alone would confuse
   two bodies of `startswith` in D0984.
4. Seal the first library. Discard local entries. Read all even ranks
   without adding shared facts. Reopen only after recording all misses.
   Complete the library on the programs that needed additions. Seal it
   again and audit each shared winner and static answer in the world
   after wrapper installation. Reread all 100 with no further library
   growth. A program can add its wrapper and queries involving variables
   it creates. The Julia world number is distinct from an image's
   event count. The latter is checked locally on every ticket.
5. `World.antt` checks the definition's answer, including exact binder
   references, instead of supplying a winner. `Replay.antt` drives
   `Step.move` for at most 16,500 moves. Only complete writes to
   descriptor one are served. Require a return of nothing and the
   fresh reference bytes. A negative lookup, an unlisted choice,
   an unsupported request or an exhausted budget gives no success.

## What remains trusted

This certificate lives in memory for these calls. It does not persist
Julia identities across processes. The two-stage reading tests
reuse. No speedup was measured. The reader, Julia’s
lowering, reflection, interpretation of source by the yardstick,
normal-form decoding and proof generation connect the terms to Julia.
AnTT checks closed equalities, using the project's nat, char and string
extensions. Treat the definition's primitives, subtyping and host
conventions as assumptions about Julia.

The reader compares the definition's projection of code. Debug and
source locations, ignored metadata, foreign-call library, calling
convention and GC roots are outside it (`readback.jl`, lines 234–253).
The declaration check admits certain opaque runtime field types as
Any (lines 277–296). Thunk code is checked on entry. No claim is made
about every field of the heap representation of CodeInfo, unused
addresses, arbitrary introspection or unvisited calls. The stdout
object is an open Filesystem.File at descriptor 1. A fresh Julia can
use an IOStream. The ticket count describes the definition's run.

Three programs use the table adapter specified in `Inference.jl`
(see `definition/tools/toy.jl`, lines 165–192). The reader restricts
the queries to singleton functions and closed argument tuples. It
recomputes the four answers with the pinned Julia compiler and checks
the table for missing, repeated and extra entries. This does not
establish the correctness of compiler inference.

## Exporter repairs

The nine patches under `repairs/` have repository-root paths. The
scripts change no file of the exporter itself and apply the patches to
private copies. `regenerate.sh` gives the order. `given/` holds the
five original traces and images. `reexport/with-driver/` shows a
private method leaking into D0988 with only the binder patch.
The replacements use the complete stack and the opt-in single-entry
`--isolated` mode. The fresh Julia check in the exporter cannot certify
the image. Each replacement goes through the same independent reader
and proof as every archived image.

Each subfolder documents its failing example and test. The lowering
repairs cover closure names, one lowering per statement, parser
edition and synchronous expansion output. The runtime stream repair
has a buffering limit. The starting-state repair refuses changed
writable roots. Ordinary batch mode can still repeat calls. Isolation
supports a single simple result and a separate native process.
`repairs/isolated/Counter.antt` checks the mutable-literal regression
separately from the sample. The binder repair leaves a real disagreement
with compiled execution visible in its own regression.

## Optional cost experiment

Pass the printed scratch directory to
`nice -n 19 bash docs/frontier/rfc02/round-1227/check-an-image/round3/batch.sh DIR`. This compares a list
of the first four reports to four individual cold normal forms, under
the same two GiB peak limit per invocation. It requires GNU time and
compares the full text, adding just the outer list syntax. This test
has no role in deciding whether a program passes.
