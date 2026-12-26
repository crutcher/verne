# Calls for the interpreter

Run these commands from `all-by-script/`. Set `EVAL_WORK` to a writable scratch
directory. These use [the evaluator's tool finder](../../evaluator/find.ts),
Julia 1.14.0-rc1 on x86-64, Bun, AnTT and the unproved evaluator.

```sh
nice -n 19 bazel build --jobs=3 //docs/frontier/rfc02/evaluator:evaluator_unproved
nice -n 19 bun examples/collect.ts First Direct Solo Flow
nice -n 19 bun examples/profile.ts First.t001 Solo.t001 Direct.t007
```

For existing programs from this repository, use

```sh
nice -n 19 bun examples/collect.ts Depth Words Methods Control Values Programs Extras Gcd Push Reverse
```

[collect.ts](collect.ts) names each source file. `Control` and `Values` are
selections of the definition's own examples. The other groups take whole
files of zero-argument methods. These calls have their own sample sizes.
They are separate from the yardstick of Julia scripts.

* [First](First.jl) covers simple methods, including a call to addition.
  The extra `.after1` files start **after one move by the unproved evaluator**.
* [Direct](Direct.jl) returns triples of function, arguments and result.
  Only the inner call starts the interpreter. This exercises primitives
  without dispatch to a Julia method.
* [Flow](Flow.jl) contains short methods written for this experiment. They
  exercise local control flow without calling Base. `Solo` takes the same
  source and retains only the event that adds the selected method
  before boot. It keeps the exported heap and declarations. Test dispatch
  first with one method, then with the full image. Count each method once.

## What the comparison means

The script runs the [exporter](../../definition/tools/export.jl) using Julia with
`-O1 --startup-file=no --threads=1 -C x86-64`. The script asks AnTT to print
the checked image and the definitions. The evaluator computes
`Run.booted image f args`, then `Run.lasts ours 2000` and `Run.quietly ours`
for that many moves. The log is quiet. A request for host input cannot
make progress on this log.

Look in `$EVAL_WORK/programs/GROUP.tsv` for the id, move count and result
for each exported call. A row marked `right` has exactly the exported
return or exception as a tree of constructors, with empty output on both
streams. The script skips answers with references, memory references,
pointers or gaps, and any answer that fails that check. Use the ids from
the latest table. A previous run may have left other files there.

Each accepted `ID.json` holds the starting state, the move count and the
expected optional ending. Naturals use decimal strings. The export, the
evaluator, the comparison and the loader are outside the proof. Only the
Rattle driver tests generated execution.

[profile.ts](profile.ts) measures the evaluator from this state. It quotes the
state as literal data, runs with `--plain --profile` and checks the ending.
`ID.profile` lists the Julia globals it touched, code visits, calls and
inclusive ticks. Inclusive counts overlap. These profiles guide the next
implementation step. Eager code may need more functions.

## Nine scripts from the original yardstick

Run `yardstick.ts` without arguments for all nine, or name a subset.

```sh
nice -n 19 bun examples/yardstick.ts C048 C007 C171
nice -n 19 bun examples/yardstick.ts C055 C053 C044 C049 C051 C045
nice -n 19 bun driver/check.ts "$EVAL_WORK"/yard/programs/C*.t001.json
```

These scripts from `tests/conformance/run` all end with uncaught exceptions.

| Id | Script | Exception |
|---|---|---|
| C007 | `bool_divide` | `DivideError` |
| C044 | `fieldtype_bad_index` | `TypeError` |
| C045 | `fieldtype_bad_index_type` | `TypeError` |
| C048 | `fieldtype_bounds_none` | `BoundsError` |
| C049 | `fieldtype_bounds_tuple` | `BoundsError` |
| C051 | `fieldtype_missing_tuple` | `FieldError` |
| C053 | `fieldtype_not_datatype` | `TypeError` |
| C055 | `fieldtype_not_type` | `TypeError` |
| C171 | `subtype_not_type_left` | `TypeError` |

The collector checks that rc1 exits with status 1 twice, with no output before
the diagnostic. It also catches the exception and compares all its fields.
It uses the original yardstick lowerer and wrapper and a fresh single-call
export. It compares the evaluator's ending with the expected exception and
its move count with [the yardstick table](../../yardstick/table-repaired.tsv).
Each `TypeError` holds a reference to an empty string. The collector checks
the string's type, size and cells in the evaluator's final heap.

For each completed case, compare the driver's entire final state with the
evaluator's. This checks the contents of references in the driver's result.

```sh
id=C048
dump=$(mktemp -d "$EVAL_WORK/dump.XXXXXX")/end.json
nice -n 19 bun driver/check.ts --boot --dump "$dump" "$EVAL_WORK/yard/programs/$id.t001.json"
nice -n 19 bun examples/yardstick.ts --verify "$dump"
```

## Reproduce the run table

First generate the standalone print and build the interpreter as described
in the [parent directory](../README.md). Prepare the groups above and all
nine scripts. For a smaller peak footprint, prepare the scripts individually.

```sh
for id in C007 C044 C045 C048 C049 C051 C053 C055 C171; do
    nice -n 19 bun examples/yardstick.ts "$id" || exit 1
done
nice -n 19 bun examples/measure.ts 20
```

The final line gives a fresh scratch directory. [measure.ts](measure.ts)
uses the current group tables, excludes the simplified Solo images and
the `.after1` states, enables checked boot, and saves the runs in
`results.tsv`. An early stop records the length of the completed prefix.
Each completed original script also goes through `--verify`.

The timer starts after one execution. Each repetition clones the initial
shared handle, invokes the checked loop and drops its result. It excludes
startup, fixture handling, comparison and output. For a group, divide the
sum of the completed times by the sum of the completed moves. Times in
`ticks.tsv` come from separate one-move runs from each successive state
of a script. They include their own clone and drop. Do not add them to the
whole-run times. These commands use wall time on a shared machine.
