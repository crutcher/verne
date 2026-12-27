# When can two Julia types share a term?

Two closed tuple types can have the same spelling and compare identical.
Julia code can still ask which variable belongs to which type. This
experiment follows that question through image export, method calls and
a one-statement optimization.

## Run

Use this worktree's root on the research machine. The command uses Bun,
the local Julia 1.14.0-rc1 and AnTT installations named in [check.ts](check.ts),
and the libraries in [antt-project.json](antt-project.json).

```sh
nice -n 19 taskset -c 0,1 bun docs/frontier/rfc02/round-1227/lost-distinction/check.ts
```

The driver prints a fresh directory under `EVAL_WORK`. It leaves all
generated modules and logs there. Only two exporters run together. Each
child has a 110 second timeout. The last child checks the staged `src`
with two jobs, a 4 GiB limit, no holes and no cache reads. The driver
copies the modules in [src](src) and generates the remaining modules
named by [Lib.antt](src/Lib.antt). Check the staged project, since the
large inputs are deliberately absent here.

Use the stock Julia flags `-O1 --startup-file=no --threads=1 -C x86-64`.
The other measurement adds `--compile=min`. To see just the call order
effect, run these commands in separate processes.

```sh
j=/opt/julia-1.14.0-rc1/bin/julia
for first in AA AB; do
  nice -n 19 "$j" -O1 --startup-file=no --threads=1 -C x86-64 docs/frontier/rfc02/round-1227/lost-distinction/tiny.jl "$first"
done
```

## Read the checks

1. [alias](alias/pick.jl) and [distinct](distinct/pick.jl) differ only
   in the definition of B. [twins.jl](twins.jl) checks the two results
   and inspects the optimized instruction. [Collision](src/Collision.antt)
   compares the complete public data from both stock exports. The driver
   also checks the exact difference in the comments. It copies both
   files to the checker unchanged.
2. [variables.jl](variables.jl) adds controls. The exporter's type table
   uses Julia identity. [keep.jl](keep.jl) evaluates a copy in memory
   with a key consisting of the old type and the sequence of variable
   objects, including repeats. A shared outer variable can hide distinct
   ones inside. [Images](src/Images.antt) checks the exact two changed
   binding events, then boots each call afresh and allows 550 quiet moves.
   The expected answers alongside the calls never drive the runs.
3. [plans.jl](plans.jl) accepts only one optimized return, with a Boolean
   literal or the first explicit argument. It maps Julia argument 2 to
   slot 2. [Compare](src/Compare.antt) dispatches on both sides. It
   replaces the selected code on the fast side and compares the entire
   state at return to the caller. The source takes 15 moves on true and
   14 on false. The replacement takes two including selection. A second
   check looks at top-level returns where a caller cannot discard them.
4. [Trace](src/Trace.antt) lists the method frames entered on these
   straight paths. It checks the actual types first, then applies
   `Written.written_ty`, the encoding used by `Types.same_ty`. It never
   substitutes that encoding for an argument value.
5. [run.jl](run.jl) calls the 25 numbered probes in order in each mode.
   [Score](src/Score.antt) checks their lengths, mismatches and counts,
   plus agreement between the compiled run and the exported answers.
   Each score counts Boolean returns only.
6. [history.jl](history.jl) varies the first call, request for typed
   code or request to precompile. AA asks about a shared variable and
   AB asks about distinct ones. The program checks the world and the
   actual constant returns. [equality.jl](equality.jl) calls through
   mutable storage so that the two values are dynamic.
   [wire.jl](wire.jl) measures serializer output without reading a field.

## Boundaries

The checker receives data from Julia. It does not check the source
translator, the IR reader or native code. Minimal compilation is an
independent observation of the selected examples. It is not a language
specification. The proofs use these images and a single quiet thread.
They cover both Boolean values for the main method, not other input
types or arbitrary heaps. The table change is a trial on finite type
terms. It has no general sufficiency or cost bound. It does not handle
arbitrary object graphs, mutation of type variables or reuse of an
earlier representative before export.

See [TESTS.md](TESTS.md) for predictions and ways to disprove them.
The dynamic pair test did not exhibit a first-call effect. The literal
callers did. The final optimizer comparison uses a Boolean branch so a
single compiled method can be checked on all its inputs.
