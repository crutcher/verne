# Which run files does the source theorem reach?

At `efe436913`, the diagnostic accepts **121 of 577 files** with the
original rules and **538** with the extended rules. Each file counts
once. We examine each reached statement, including both arms of a
branch. An uncaught throw or resolution error ends that prefix.

| Rules | Normal | Throw | Resolution error | Rejected | Parse diagnostic |
|---|---:|---:|---:|---:|---:|
| Original | 50 | 71 | 0 | 453 | 3 |
| Extended | 337 | 164 | 37 | 36 | 3 |

All 50 original normal finishes and 71 original throws keep their
classification. The 417 new files add 287 normal finishes, 93 throws
and 37 resolution errors.

From the repository root, run the census alone with

```sh
nice -n 19 bash docs/frontier/rfc02/source-methods/census/run.sh
```

Set `RATTLE` to the Rattle checkout with a built compiler if it is not
a sibling. The script archives the crates and tests into scratch. It
makes eight helpers and one enum public in that copy. [main.rt](main.rt)
is a compiled diagnostic with no proof. It mirrors `BroadTest.test`
at `5f3dfd699` and, with `--expanded`, [ImportTest.check](../examples/ImportTest.antt).
It parses at CLI limits and starts each file from `base_process()`.
The original pass advances with `run_one` and refusing answers. The
extended pass uses `run_one_with` and the reference platform. The two
compiled engines must agree on both tables. The script also checks
whether the fixture begins with `ok`, allowing listed differences.

In `count.tsv` and `expanded-count.tsv` the columns are path, outcome,
last reached statement (one-based), first rejection category and detail.
The two `details.tsv` files give extra information about some shapes.
Removing one blocker can expose another. Temporaries introduced by
desugaring blocked 55 files first. Curly syntax and module operations
blocked 39 each, tuples 37, struct declarations 36 and resolution errors
35. Loop forms blocked 22. The largest group left is module method bodies
that need global references rewritten (15).

## From a syntax count to checked runs

Run [the main command](../README.md#check-from-the-repository-root).
The count alone cannot show that the tree finishes. [draw.ts](draw.ts)
orders all 538 by the SHA-256 digest of the UTF-8 string
`source-methods/efe436913/` followed by the bare filename including
`.jl`. It takes the first 40 without filtering known differences. Find
the filenames, outcomes, modules and sizes in `census/sample.tsv` under
the first scratch directory printed. The draw has 23 normal finishes,
13 throws and four resolution errors. Ten files passed the original
recognizer. The other 30 are new.

Each generated AnTT module uses the file bytes and its recorded Julia
1.14.0-rc1 `.out` bytes. [Reference](../examples/Reference.antt) checks
the file predicate, completion with budgets 128, 512 and 64, and the
exact status line, rendered logs with filename `FILE`, and stdout. It
applies `Imports.program` to get agreement of the complete result with
the lowered spec. None of the 40 was replaced.

Two separate checks keep these conclusions distinct.

* For the seven files in `known_differences.txt`, check the predicted
  Verne bytes the same way and prove that they differ from the fixture.
  In `rule_unpacking_value.jl`, for instance, Julia prints 1 and Verne
  prints `(1, 2)`.
* For six cleanup files and `try_break_inner.jl` outside the 538,
  [Checked](../examples/Checked.antt) compares both full runs by
  computation. Persistence extends equality at 512 to every finished
  lowered run. These instances do not extend the general fragment.

To check a further 489 files, set `stage` to the first scratch directory
printed by the main command and run

```sh
nice -n 19 bash docs/frontier/rfc02/source-methods/census/audit.sh "$stage"
```

This optional pass uses the normal AnTT cache and writes a manifest and
one log per batch. It leaves two syntax hits without a certificate.
`many_methods.jl` exceeds the 4096-byte audit cutoff and runs a loop
20,000 times. `deep_recursion.jl` asks for 50,000 nested calls and hit
the checker step limit in its original batch. These two output
comparisons remain open.
