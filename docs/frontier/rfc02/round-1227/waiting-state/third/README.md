# Check the operation that survives a pause

From the worktree root run

```sh
nice -n 19 taskset -c 17 bun docs/frontier/rfc02/round-1227/waiting-state/third/run.ts
```

Choose one available CPU if 17 is unavailable. The runner uses this machine's
AnTT, Rattle, Julia 1.14.0-rc1 and rc2, and rc1 source tree. To override the
paths set `ANTT`, `RATTLE`, `JULIA_RC1`, `JULIA_RC2` (executables) and
`JULIA_SRC`. It prints its new scratch directory under `EVAL_WORK`. Each
child process has 108 seconds. The two proof checks use one worker, 3 GiB
and no cache. Pass `--warm` to use the cache while editing.

1. [run.ts](run.ts) runs the complete definition check. It compares the
   named foreign clauses of `Outside.outside` with the table and adds
   `_import` from `Calls.builtin`. This inventory counts a primitive if its
   own row can suspend. It excludes calls forwarded to Julia and the
   private `verne_event` hook. The source scan is a cross-check for this
   revision. It cannot infer effects of arbitrary new code.
2. Julia runs its original single-binding test, then the four conflicts
   and two delayed declarations from [import.jl](../second/import.jl)
   in fresh processes. The parent compares both streams. The runner also
   checks `write(IOStream, UInt8)` and the unchanged prompt loop.
3. The runner exports the two programs into a scratch project with the
   boot loader. [Imports.antt](Imports.antt) takes the images and entry
   points, ignoring the exporter's expected answers. The proof starts
   after lowering. It includes two tests of a definition change while
   a warning waits. [Cuts.antt](../../../boot-load/Cuts.antt)
   tests the old cuts, a split file, lowerer delivery, early returns,
   mismatches and a boot flag. The unchanged `names/src/Caught.antt` and
   `evaluator/theorem/Claim.antt` check the file-code path and the
   evaluator's host. This command does not build the C observer or
   capture an entire boot.

## Interface changes

The paths here are relative to `docs/frontier/rfc02/`.

* `waiting`, `asks` and `wonders` carry a `Pending`. Use
  `Meaning.request_of` on a task's action or `Outside.question` on the
  pending value. Only that question goes into the transcript. The
  source bytes of a write are fixed at issue. Concurrent changes to a
  buffer no longer cause a second read or a comparison on reply. This
  choice makes no claim about the timing of racy native writes.
* `Step.here` and `Outside.outside` take no answer. `Calls.respond`
  finishes a pending operation. A host supplying code can still send
  `file_result (ref CodeInfo r)`. The loader sends `file_value v` after
  evaluating the file. A void receipt ignores the payload. A count
  requires a number.
* Boot scripts use `Loader.walk` and `Loader.resume`. A cut has an
  explicit field on the result. A completed prefix of split forms is
  a prefix only. Supply the matching closings for a complete file.
* Before merging dependent experiments, replace the replay rule in
  `definition/SHAPES.md:24` and `definition/DECISIONS.md:13`. Update
  `tasks/src/Wait.antt`, `extract/src/requests.rt` and the state mirrors
  in `transcribe` and `stackless`. Regenerate and check `same-state`'s
  reference traversal. These files are outside the permitted edit
  directories. Round two preserves the counterexample against its
  original revision. Its proof of failure belongs on that revision.

## Compare the original 438 names

Run at the worktree root. This counts today's direct requesters among
the old names and lists the seven names added since that revision.

```sh
table=docs/frontier/rfc02/definition/table.tsv
nice -n 19 taskset -c 17 git show "458d13f7e:$table" |
  nice -n 19 taskset -c 17 awk -F '\t' '
    FNR == NR { if (FNR > 1) { old[$1] = 1; earlier += ($11 == "Outside") }; next }
    FNR > 1 {
      if (!($1 in old)) print $1, $11
      else if ($11 == "Outside" || $1 == "_import") count++
    }
    END { print length(old), earlier, count }
  ' - "$table"
```
