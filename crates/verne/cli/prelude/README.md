# The small prelude (#2065)

Base's methods given as Julia source, which `verne` runs as Base's before a program's first statement.
These are the methods that must call code a program can change (docs/design/arrays.md §4, rule 2; the
maintainer's answer on #1996, A+C): a host builtin never calls back into the program, so a method that
must, such as the generic `first(itr)` that calls the program's `iterate`, is Julia's own text here.

**What is here.** `base/*.jl`, one file for each of rc1's files it draws on, run in path order. Every block
of text is rc1's (Julia 1.14.0-rc1, commit `31c5bbd047`), byte for byte, under a pin that names its lines:

```julia
#@ base/tuple.jl:163-172
function indexed_iterate(I, i)
    ...
```

**Checks.**
- `bun tools/typescript/src/prelude.ts --check` compares each block with the reference Julia's own
  `share/julia/base/` (a static presubmit step, where the reference Julia is installed).
- `bun tools/typescript/src/prelude.ts` writes `../src/prelude_text.rt`, the files' bytes as one constant;
  `generated.ts --check` fails while it is stale.

**How it runs.** `cli::base_process` parses the text and runs it with `lower::base_source::run_base`: each
statement expanded as Base's, a definition of Base's function renamed `Base.f`, run in Base so its code's
globals are Base's and a name it binds is Base's own, Base sealed after it (lower's README, "Base's own
source"). It is program code that eval runs: no
axiom and no trusted table, and the pin is about fidelity to rc1, not soundness. Its statements may add
methods to functions Base already binds, and bind Base's own helpers (`_findfirst_rec`), which Main sees
only where Base exports the name.

**When it is reached.** The host's builtins answer first. A builtin of Base's whose inner call meets a
method of the program's (`first` of a program's iterator calls the program's `iterate`) refuses with
R1507, and eval then runs the method dispatch finds for Base's function on those arguments
(`deferred`): the prelude's rc1 method, when it has one. A call the host can answer never reaches it.

**Adding a method.** Copy rc1's lines with their pin into the file named after rc1's, rerun the generator,
and add a conformance program that reaches it. A block that can't be rc1's text verbatim doesn't go here
until Verne runs that text.

| Block | rc1 | Reached by |
|---|---|---|
| `first(itr)` | `base/abstractarray.jl:474-478` | `first` of a program's iterator: conformance `run/base_method_first.jl`, `run/base_method_first_more.jl` (the builtin defers, R1507) |
| `indexed_iterate(I, i)`, `indexed_iterate(I, i, state)` | `base/tuple.jl:163-172` | destructuring a program's iterator, and `Base.indexed_iterate` called on one: conformance `run/base_method_destructure.jl`, `run/base_method_destructure_more.jl` (the builtin's `iterate` meets the program's method and defers, R1507) |
