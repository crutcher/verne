# What gets slower as the library grows?

Run these probes from the repository root on Linux with Bun, the O3 Verne CLI,
Julia 1.14.0-rc1 and its matching source checkout. Give the probes a scratch
directory of their own. They replace the files they generate there.

```sh
VERNE=bazel-bin/crates/verne/cli/verne/verne JULIA=julia \
  BASE_SRC=/path/to/julia/base EVAL_WORK=/path/to/scratch \
  nice -n 19 bun docs/frontier/rfc02/walls/run.ts
```

Build the CLI with `bazel build //crates/verne/cli/verne:verne` if needed.
The first test defines 2,000 functions and checks the last one. A failure
stops the run. The following probes use the default recursive evaluator.
They need eager output, 4 KiB pages, `mkfifo` and access to the child's Linux
`/proc` files including `wchan`, `schedstat`, `io` and `smaps_rollup`.

## Reading the table

Each time is CPU milliseconds, the median of five separate processes.
The load range covers samples of the one-minute system load at the start
and at each marker. The scratch files `growth.jsonl` and `startup.jsonl`
give cumulative clocks and memory at those markers for every trial.

* `growth.ts` adds N unary identity functions, N distinct five-argument
  signatures of one function, N abstract types or N integer constants.
  All four share the empty row. `parsed` includes process start, reading,
  validation and making the expression tree through the first marker.
  `defined` covers lowering and executing the N statements. `ready`
  installs the unary probe, a late constant and the loop function, then
  enters it. In the overload case the unary method belongs to the same
  function as the five-argument methods.
* Each later column times a loop of 1,000 iterations. All include the
  counter and comparison. `control` copies the counter. `call` calls
  the late global function, `local` calls the same function through a
  parameter, `read` reads the late constant, and `isa` tests an integer
  against Int. These loops take the comparison, addition, type and test
  as parameters to keep global lookups out of the scaffolding.
  `ordinary` uses the global callee and spells out `i < n` and `i + 1`.
  The CLI must print the expected final values and exit successfully.
* Memory is whole-process resident KiB at the marker. The use maximum
  is over the six loop endpoints. Compare it with `ready`. The peak
  columns are cumulative Linux VmHWM. Live source, allocator reuse and
  marker pages all count. These samples cannot measure bytes allocated
  or short-lived peaks inside one loop.

## Keeping short loops separate from long loads

`measure.ts` fills a pipe, then sends Verne's output there. Each marker
is one page. Once the writer is asleep in the kernel, the parent checks
how many bytes completed and sums the threads' scheduled CPU time.
It drains one page to let the child continue. Adjacent clocks are
subtracted within a trial before taking medians. Each interval includes
one marker's work. The wait itself costs the writer no CPU. The parent
checks the marker bytes and the final output on complete runs.

## Startup and collisions

`startup.ts` puts a marker before each real source file, stops that
child at its first write and sums the CPU readings for a complete pass.
Each file gets a fresh CLI. A syntax error later in the file can leave
a runnable prefix, including the marker. Reaching the marker establishes
neither a clean parse nor successful library execution.

The second pass lowers and installs a synthetic library in one process.
It defines 6,000 functions with Int and Bool methods, adds Float64 methods
to 5,000 of them, then declares 1,000 abstract types and 16,000 constants.
Its separate parse time should be left out when combining these costs with
the real files. The combined estimate assumes methods come first in
one module. Installing types and constants first leaves more names to
copy while lowering the methods. Real bodies, macros and initialization
can also change the cost.

After installation, `literals` times 1,000 separate top-level statements
containing just `1`. Then two loops each make 500 pairs of local calls.
The first 33 Int definitions add two type nodes each, one for the function
and one for the signature. Calling with Int reuses that signature. Thus
f0 and f31 use different slots in the current 64-slot cache. With f0
and f32 the handles differ by 64 and the two answers evict each other.
The slots predict conflicts under the current store layout and cache policy.
The probe measures CPU time without counting misses. The identity methods
return the same value, so the result cannot distinguish which one ran.

## How much dispatch lies behind one expression?

`questions.jl` observes the existing toy interpreter's ordinary method
requests before its cache. It checks the set against the interpreter's
own cache and omits the entry wrapper. File output fixes the stream type
for `println`. The vector literal is part of the sort expression.
The trace includes calls to the toy interpreter’s own helpers. For example,
look for `Main.Prelude.splat` in the sort rows. Each such key contributes
once to the perfect-reuse model, regardless of its call frequency.
`questions.tsv` lists the world, full call tuple, frequency and family
size for each key. `questions.out` contains totals and the printed x.

A family is the result of asking rc1 for every arity of that callable
type, including constructors. The sums charge once per key or once per
call. Whole-table columns use a hypothetical 17,000-entry table or
the full rc1 census including the compiler. These are models of visits.
The toy uses host dispatch and builtins. It does not observe the optimized
native call graph, Verne's cache misses or the kernel's candidate sets.
