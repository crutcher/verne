# Julia library checks

Use the Julia 1.14.0-rc2 checkout on the local branch
`verne/1.14.0-rc2-library`. The code and regression tests live there.
From this worktree, with the patched checkout at `$EVAL_WORK/julia`, run

```sh
nice -n 19 bash docs/frontier/rfc02/round-1227/julia-repairs/check.sh "$EVAL_WORK/julia"
```

The script expects a built Julia. To rebuild a provisioned checkout,
use `nice -n 19 env JULIA_IMAGE_THREADS=4 make -C "$EVAL_WORK/julia" -j4 julia-release JULIA_PRECOMPILE=0`.
Skipping extra precompile statements saves build time. The new system image still
contains Base and the compiler. Julia's full test driver can take much longer
than the focused checks because it prepares all standard libraries first.

Pass the original rc2 executable as a second argument to the script to
measure the baseline. This mode prints discrepancies and skips assertions
specific to the repair. The checkout argument still supplies the scanner.
Use the same architecture for both runs.

* `defaults.jl` generates five pairs of methods differing by one local
  name. Each pair has a competing one-argument method and a control call
  with a different argument type. The script also tests indirect bounds
  and keyword scopes. Both lowerers run in fresh processes.
* `views.jl` compares 8 byte operations and 30 string operations on five
  inputs, each with two index types against an Int control. String results
  compare as strings. Code units compare as byte vectors. Two exceptions
  compare by type. A second check runs the UTF-8 table byte by byte.
* `reads.jl` counts property calls with and without normal compilation.
  The property method delegates to the real field after counting. This
  measures those callers only. An optimizer can hide a call.
  It also runs the original effects examples from issue 3130. The four
  results are mutability, an unused mutability check, the element type
  inside a try block and the change in the field-count probe counter.
* `fields.jl` drives Julia's new `test/type_properties.jl` scan. A row is
  an inferred call, so more than one row can point at a source line.
  `maybe` means the receiver's type overlaps `Type`. A possible read is
  for review. Only definite reads, failed inference or an empty control
  group fail the check. The scanner uses compiler internals of this release.
* `scope.jl` is separate. Run it as
  `nice -n 19 "$EVAL_WORK/julia/julia" -O1 --startup-file=no --threads=1 docs/frontier/rfc02/round-1227/julia-repairs/scope.jl`
  on both builds to see cases where the new dispatch rule changes behavior.
* `annotation.jl` shows the original scope problem in positional type
  annotations. Run it like `scope.jl`. To use the older lowerer, set
  `JULIA_USE_FLISP_LOWERING=1` before starting Julia. A syntax error from
  the second definition is one of the outcomes under investigation.
* `edges.jl` exercises small byte vectors at the first and last representable
  indices. It uses the offset array in Julia's tests and a custom vector
  that translates a large index before indexing small storage. The script
  runs only on the patched tree, with bounds checks forced on. It checks
  one valid and one invalid three-byte sequence at several offsets.

To test the source package in groups, use the absolute path to an rc2
binary and choose `functions`, `compat` or `rest`. This loads the package
from the checkout even when using an installed Julia. It does not exercise
the setup or cleanup of the standard test driver.

```sh
nice -n 19 bash docs/frontier/rfc02/round-1227/julia-repairs/lowering.sh "$EVAL_WORK/julia" "$HOME/.local/opt/julia-1.14.0-rc2/bin/julia" functions
```

To run Julia's own files in isolated modules, use the command below from
the worktree. Choose a few test names at a time. `suites.jl` loads the test
files directly. It bypasses test selection, worker setup, precompilation
and the driver's environment checks. It leaves the file assertions intact.

```sh
suites="$PWD/docs/frontier/rfc02/round-1227/julia-repairs/suites.jl"
cd "$EVAL_WORK/julia"
nice -n 19 env OPENBLAS_NUM_THREADS=1 JULIA_PKG_OFFLINE=true \
  ./julia -J "$PWD/usr/lib/julia/sysbase.so" -O0 --startup-file=no --threads=1 --compiled-modules=existing \
  --check-bounds=yes --depwarn=error "$suites" keywordargs syntax
```

The command uses the Base image linked before the final precompilation
step. For the finished executable, omit the `-J` option and its argument.
The file groups are `keywordargs syntax`, `reflection`,
`strings/basic strings/stringview strings/util`, `strings/annotated strings/io`,
`strings/search strings/types`, and `offsetarray`.

For `core`, allow Julia to precompile the modules it creates. From the
same checkout, keeping `suites` set as above, run

```sh
export JULIA_DEPOT_PATH="$EVAL_WORK/test-depot:" OPENBLAS_NUM_THREADS=1
export JULIA_NUM_PRECOMPILE_TASKS=1 JULIA_IMAGE_THREADS=1 JULIA_PKG_OFFLINE=true
nice -n 19 ./julia -O0 --startup-file=no --threads=1 --pkgimages=no \
  --check-bounds=yes --depwarn=error "$suites" core
```

Use that command with `tuple` and `show` too. For `errorshow`, use
`-O2 --compiled-modules=existing` in place of `-O0`. The stack trace tests
depend on optimization. Compare with `-O0 --compiled-modules=existing`
on each binary. For flisp, set `JULIA_USE_FLISP_LOWERING=1` and use
the first file-group command without `-J` or its argument. Compare against
the stock binary with the original `test/syntax.jl` from `ca0c5c992f`.
The dispatch expectation changed on the branch, so using the new test
on both builds will show a difference.

The vendored package suite normally starts after `test/testdefs.jl`
has cleared the error hints. Its launcher puts back the hint it needs.
From the Julia checkout, with the depot and thread limits above, run

```sh
nice -n 19 ./julia -O0 --threads=1 --startup-file=no --compiled-modules=existing \
  --check-bounds=yes --pkgimages=no -e 'using Test; empty!(Base.Experimental._hint_handlers); include("JuliaLowering/test/runtests_vendored.jl")'
```

The full driver also prepares all standard libraries. From the checkout
with the same depot and thread limits, repeat the combined run with

```sh
nice -n 19 env JULIA_CPU_THREADS=4 JULIA_NUM_PRECOMPILE_TASKS=2 \
  timeout -k 7 125 ./julia -O0 --threads=1 --startup-file=no --pkgimages=no \
  --check-bounds=yes test/runtests.jl strings reflection core syntax keywordargs JuliaLowering
```

A first run may use most of the time to populate the depot. The initial
attempt used `JULIA_CPU_THREADS=2` and `timeout -k 7 120`.

## Round two

From the worktree, run the local Julia branch with

```sh
nice -n 19 bash docs/frontier/rfc02/round-1227/julia-repairs/round2.sh "$EVAL_WORK/julia" --complete
```

Each Julia process has one thread and a 115 second timeout. The full
sweep runs 16 partitions in sequence. Omit `--complete` for a short run.
This still tests every representable triple. It checks every GCD
overflow but only LCM triple overflows with last operand 2.

* `examples.jl` checks the reported next power and reductions, including
  both orders and vector calls.
* `previous.jl` prints the results of three large powers. When supplied
  with a source file it loads just its `prevpow` definition in the current
  process and asserts agreement with repeated BigInt multiplication.
  The script uses a local copy of rc2 with the integer function change
  from [PR 66160](https://github.com/JuliaLang/julia/pull/66160/files)
  applied, at `$EVAL_WORK/pr66160.jl`. Supply another such copy with
  `PREVPOW_SOURCE`. The upstream patch is outside both branches.
* `bindings.jl` checks both lowerers on a local name, an initializer
  that reads the surrounding variable, a nested `where` and a generated
  method. `bounds.jl` is a separate probe for a remaining problem in
  transitive bounds. Run it like `annotation.jl`.
* `powers.jl` covers every pair of Int8 and UInt8 inputs for the two
  powers, GCD and LCM, including mixed pairs. The power oracle advances a
  BigInt by multiplication as the target grows. It checks domains and
  result types separately, including the base-two shortcut.
* `reductions.jl` enumerates same-type pairs and triples in both
  public forms, as separate arguments and as vectors.
  It stores one row per distinct exact pair result. Each cell uses the
  binary BigInt operation again. Storing the exact result in Int is safe
  because even 255 cubed fits. This checks only the direct public calls.
  To repeat one partition, pass `--complete Int8 -128:-97`, for example.

For the stock comparison run both numeric scripts from the worktree.

```sh
for probe in powers reductions; do
    nice -n 19 "$HOME/.local/opt/julia-1.14.0-rc2/bin/julia" -O1 --startup-file=no --threads=1 \
        "docs/frontier/rfc02/round-1227/julia-repairs/$probe.jl" --baseline
done
```

For Julia's own integer tests use the file-group command above with
`intfuncs`, then `numbers`. Regression tests are in `test/intfuncs.jl`,
`test/keywordargs.jl` and
`JuliaLowering/test/functions.jl`.

The full sweep was partitioned by the first input as in the script.
For the second pass we used the newly linked Base image while the final
image was compiling. To select that same image, add
`-J "$EVAL_WORK/julia/usr/lib/julia/sysbase.so"` to Julia's flags.
The legacy source can be rebuilt separately with
`nice -n 19 make -C "$EVAL_WORK/julia" -j1 julia-src-release`.

For the remaining scope cases run

```sh
for mode in 0 1; do
    for file in bounds annotation_forms; do
        nice -n 19 env JULIA_USE_FLISP_LOWERING=$mode "$EVAL_WORK/julia/julia" \
            -O1 --startup-file=no --threads=1 "docs/frontier/rfc02/round-1227/julia-repairs/$file.jl"
    done
done
```

The first script uses a local variable in the bound of another type.
The second compares three local binders in the argument type itself.
Append `--check` to the latter to require unchanged results on renaming.
The default lowerer passes that check. Flisp still reports unbound T.

For round two the source package groups used the rebuilt binary as
the second argument to `lowering.sh`, with a 119 second timeout per
group. The full vendored test command above had a 121 second timeout
and was also tried with `-O1`.
