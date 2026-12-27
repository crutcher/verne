# Checking subtyping by possible argument lists

[The report](REPORT.md) gives the decisions and evidence.
[The method](METHOD.md) explains the input language, proof and limits.
[Round two](ROUND2.md) extends the study to unbounded tails.
The earlier static-parameter study is preserved below for context.

## Replay round two

Run this one command from the repository root. It checks all proofs
without the cache, then runs the Julia probes. Replace 17 with a
permitted CPU if the machine has changed.

```sh
nice -n 19 taskset -c 17 env OPENBLAS_NUM_THREADS=1 sh -ec '
  cd docs/frontier/rfc02/round-1227/subtype-meaning
  timeout 110 antt check --no-cache -j 1 --process-memory 4GiB src
  timeout 75 /opt/julia-1.14.0-rc2/bin/julia -O1 --startup-file=no --threads=1 tails.jl
'
```

`src/Tails.antt` checks a mathematical model. Each plan is a product
of independent intervals of counts starting at zero. A finite alphabet
makes its challenge a finite word. A union can have many such plans.
The maximum finite right quota bounds each finite entry. Repeating an
unrestricted tag once more than that forces an unrestricted reply.

`tails.jl` enumerates plans for small, stored `Vararg` types and tries
one challenge per left plan. It uses the largest machine integer for
infinity. Each example has at most two variables so finite quotas are
at most two. It uses a given alphabet. Include every possible left
tag for a positive decision. A subset suffices for a counterexample.
For the abstract positive test, each representative stands for an
entire branch of the nominal tree. Each right alternative there is
a closed branch with no variables. The two class probes use actual
objects as witnesses outside the ordinary tag grammar.

The small grid puts Int8 values first, then Int16, then Int32. It
tries all five counts from zero through four independently on each
tag. O has two variables with bottom lower bounds. In Y their lower
bounds are Int8 and Int16. Each output counts changes to Julia membership
after clipping, then lists differences between the model and Julia.
Clipping each count at three means only 61 rows per signature
actually change length. The probes do not enumerate permutations.

The proof covers the quota model. The Julia translation and the
assumption that only selected occurrences trigger diagonality remain
to be justified. It does not predict static parameter reads, method
order or all of Julia. The output puts rc2's answers beside those of
the model. Only the shipped test operands at the indicated lines of
the supplied rc2 installation are evaluated from source.

## Replay the subtyping study

From this directory, use the supplied AnTT and Julia 1.14.0-rc2.
Only the standard and native AnTT libraries are needed. The paths in
`antt-project.json` point to the local checkout. No project build,
network or package installation is needed.

```sh
export PATH="/opt/antt:/opt/julia-1.14.0-rc2/bin:$PATH"
export OPENBLAS_NUM_THREADS=1
nice -n 19 timeout 110 antt check --no-cache -j 2 --process-memory 4GiB src
nice -n 19 bun pairs.ts
jl() { nice -n 19 julia -O1 --startup-file=no --threads=1 "$@"; }
jl laws.jl
jl history.jl plain
jl history.jl primed
jl given/lost-yes.jl
```

The first command after the exports checks all theorems including both
directions of the decision and the generated examples. The cache can
also be used by omitting `--no-cache`. The next command verifies that
the predictions still generate exactly `src/Sample.antt`. It compares
them with rc2, counting disagreements and separating tuples. To inspect
the generated declarations alone use `nice -n 19 bun pairs.ts --emit`.
`shapes.jl` checks the stored heads. Two warnings for unused S in
methods f0 and f9 are expected. The [stored forms](METHOD.md#why-the-stored-head-matters)
explain them.

Run the history cases in different processes. They intentionally differ
only in an earlier type construction. The final script is supplied
evidence from the earlier research.

For another head pair, use the notation in `src/Sample.antt`. For
example, given the two heads at the top of `src/Checks.antt`, evaluate
`subtype diag broad` in the sense of `src/Heads.antt`. A positive claim
has type `Subtype diag broad` and proof `confirm diag broad refl`.
A negative one uses `¬ (Subtype broad diag)` and `refute broad diag refl`.
The kernel evaluates the decision to check the equality. The grammar
contains ordinary tags, one invariant cell and two bounded variables.
It does not parse Julia or decide unrestricted Julia subtyping.

---

# Checking static parameter reads

Run from the worktree root with Julia 1.14.0-rc1 on PATH. Set `EVAL_WORK`
to a scratch directory. The new inputs are committed. Generated tables
stay in scratch. Build the CLI with the commands under Checks.
The programs use simple literal values. No floating point calculations are
compared.

## Inputs and counts

`fit.jl` checks why a readable value needs a selected path and a least
solution. It also checks the equal signatures and the error on the
pinned-bottom example. The other order witnesses are in `order.jl`.

`draw.jl` made `heldout.txt` before testing. It follows the random section
of `given/generators/paths.jl` with a fresh seed and excludes both old
draws. The 5,000 rows are distinct programs. Replaying uses the committed
file directly.

```sh
export OPENBLAS_NUM_THREADS=1
jl() { nice -n 19 julia -O1 --startup-file=no --threads=1 "$@"; }
jl docs/frontier/rfc02/round-1227/subtype-meaning/fit.jl
for name in paths kinds dependent; do
  jl "docs/frontier/rfc02/round-1227/subtype-meaning/given/generators/$name.jl"
done
v=bazel-bin/crates/verne/cli/verne/verne
nice -n 19 bun docs/frontier/rfc02/round-1227/subtype-meaning/score.ts "$v" final 1485 kinds dependent
jl docs/frontier/rfc02/round-1227/subtype-meaning/order.jl final 1485 kinds dependent
nice -n 19 bun docs/frontier/rfc02/round-1227/subtype-meaning/slots.ts
nice -n 19 bun docs/frontier/rfc02/round-1227/subtype-meaning/score.ts "$v" final slots
jl docs/frontier/rfc02/round-1227/subtype-meaning/order.jl final slots
jl docs/frontier/rfc02/round-1227/subtype-meaning/heldout.jl
nice -n 19 bun docs/frontier/rfc02/round-1227/subtype-meaning/score.ts "$v" final new
jl docs/frontier/rfc02/round-1227/subtype-meaning/order.jl final new
```

To measure the starting tree, save its CLI as `$EVAL_WORK/base` before
rebuilding. After generating the three old sets, use the supplied checker.

```sh
for seed in 1485 kinds dependent; do
  nice -n 19 bun docs/frontier/rfc02/round-1227/subtype-meaning/given/generators/check.ts before "$EVAL_WORK/base" "$seed"
done
nice -n 19 awk -F '\t' '$7 == "refused" && $3 != "miss" && $3 !~ /:undefined/ {
  if ($6 == "undefined") lost++
  else same++
} END {print same, lost}' "$EVAL_WORK"/paths-{1485,kinds,dependent}.before
```

Each old generator records the family, program, clean prediction, retry
prediction, observed slots and Julia outcome. It probes each slot separately.
The new draw runs each original method body once. On a thrown read it
checks the first missing name and scope. The other slot can be unobservable,
so the fifth field for this set gives the first missing name or the result. The
sixth field is the actual outcome. Each set has predictions written before
execution. The old grid includes its fixed rows once.

`score.ts` runs a fresh Verne CLI for each program. It checks the row against
the saved prediction and adds the result, category, refusal code and target
class to `paths-SET.final`. A match must agree with the clean prediction.
Only then can agreement with Julia or a deliberate difference count. The
CLI can refuse a method miss or a read with no binding. A crash, unexpected
error or extra line of output stops the experiment.

As a separate check, `slots.ts` projects each old two-parameter body from
`paths-1485.tsv` into two programs for calls that matched. Each reads one
slot, so an error in the first cannot conceal the second. It uses the
separate Julia observations already saved by the old generator. Those
programs are excluded from the counts for the old and new grids.

## Witnesses

`order.jl` checks every answered difference. It saves original row numbers,
the lost parameter, the original program, Verne's result and the alternate
method head in `paths-SET.final.witnesses`. Independent parameters move
without any other change. For an old pair the script checks the throwing
pair body too. The new programs have already checked that body.

A dependent binder has a separate witness. In `{S,T>:S}`, T lacks a leaf
lower bound. Writing `{T,S<:T}` directly can impose a diagonal on two
occurrences of T and reject the call. For this comparison put
`Union{Type{T},T}` in one position in **both** controls. All the arguments
are ordinary values. None can take the new arm. Its invariant occurrence
keeps T non-diagonal in both orders. Julia must judge the original and
both control argument signatures equal. The original and first control
must throw on T. The reversed control must return exactly Verne's value
and the union of the actual types. This shows dependence on the order
of solving the inequality. The cause differs from a failed union retry.

## Checks

```sh
nice -n 19 tools/shell/quiet.sh bazel build --jobs=2 //crates/verne/types //crates/verne/eval //crates/verne/lower //crates/verne/cli/verne
nice -n 19 tools/shell/quiet.sh bazel test --jobs=2 --test_timeout=600 --test_arg=300 //crates/verne/types/... //crates/verne/eval:eval_test //crates/verne/dispatch:dispatch_test //crates/verne/lower:lower_test //tests/conformance/run_check:run_test //crates/verne/cli/verne:verne
nice -n 19 bun tools/typescript/src/adr_cases.ts --check
(cd tools/typescript && nice -n 19 bun run test)
```

The TypeScript checks require the versions in `tools/typescript/package.json`.
With a populated Bun cache and no local installation, put a launcher for
the cached `tsc` on PATH. Pass `--typeRoots` with a scratch directory
containing links named `bun-types` and `node` to those cached declarations.
