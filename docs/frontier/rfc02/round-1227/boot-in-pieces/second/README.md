# Replaying pending Julia documentation

[second.jl](second.jl) tests a replacement for one call in `Docs.loaddocs`.
It also tests two simpler choices against the same source. The experiment
requires the two local Julia releases with native symbols, Linux and GDB.
Run this compound command from the repository root. Change CPU 23 if needed.

```sh
(for v in rc1 rc2; do
  nice -n 19 taskset -c 23 timeout -k 2s 90s env DEBUGINFOD_URLS= \
    gdb -q -nx -batch -x docs/frontier/rfc02/round-1227/boot-in-pieces/second/trace.gdb --args \
    "$HOME/.local/opt/julia-1.14.0-$v/bin/julia" -O1 --startup-file=no \
    --threads=1 docs/frontier/rfc02/round-1227/boot-in-pieces/second/second.jl || exit 1
done)
```

## What the program checks

Each release supplies its own files and installed reference records. The
source lines below refer to Julia 1.14.0-rc1. Some move in rc2.

1. Use the 23 literal includes in `base/Base_compiler.jl:168–336`. This
   excludes other statements in that file. Read their top-level documentation
   forms with the old parser. For ordinary declarations execute just the
   enqueue call produced by `base/docs/core.jl:14–34`. Visit GC and Rounding
   in their own modules. Execute the whole loop at `base/int.jl:671–697`
   under the early handler. It documents call signatures without defining
   methods. The resulting list is a reconstruction. Julia has already cleared
   the original at `base/Base.jl:339–340`.
2. Use a fresh process per pass. Empty the three process-local documentation
   tables during registration to avoid duplicate warnings. Restore them in
   `finally`. Both passes execute generated registration code in the original
   modules with the JuliaLowering hooks active. The original follows
   `base/docs/Docs.jl:692–697,811–821`. The replacement expands the whole
   input, then gives `_docm` only the parts the reader uses. Function bodies
   play no role when definitions are disabled. The field scan stops at a
   constructor (`Docs.jl:357–410,728–764`).
3. Compare every stored field by value and the signature order per binding
   against the image, filtered to those files. Look up each installed signature
   in the resulting identity dictionary too. Partition keys by identity of
   their mutable `DocStr` and compare the partitions. Four pairs share records
   (`base/pair.jl:38`, `base/operators.jl:1594`, `base/float.jl:61,97`).
   The original sends both elements of each pair back through `docm`.
   The replacement uses the already expanded symbols with the same document.
   Each write updates the document's binding (`Docs.jl:248–265,464–481`).

## Native calls

[trace.gdb](trace.gdb) uses harmless priority queries as delimiters. It
requires 378 old expansions on 370 inputs and 389 calls into Scheme on
trees. Julia uses Scheme for legacy scope and also for quotations
(`src/ast.c:787–796,1048–1052,1131–1141`). It also counts all calls to
`jl_ast_ctx_enter`. All three counts must be zero during the replacement.
The same breakpoints must then see one call each for the old expansion of
the original bare `Pairs` entry. A failed assertion or either process
exiting abnormally fails the command.

The trace checks the world and global gensym counters, plus calls to the
module counter (`src/symbol.c:129–166`, `src/module.c:767`). These observations
cannot exclude all changes to the heap, bindings or compiler caches. The
test does not cover parsing, reconstruction or a cold boot in its trace.

## Attempts to break it

* `base/essentials.jl:419,788,903,1211` contain the four inner calls. The
  diagnostic alone erases syntax contexts to compare output as data. It
  also checks which whole trees fail strict conversion. `base/syntax.jl:3–25,725–733`
  distinguishes a scope layer from a full context. The escaped atomic
  field in `base/strings/lazy.jl:40` retains its origin (`base/expr.jl:1456–1460`).
  The reader checks the layer, edition and internal flag of each field and
  requires a uniform context inside it.
* For original function, assignment and macro forms, compare the signature
  expressions. Evaluate both in the source module whenever they differ.
  An unexpanded `@nospecialize` can lose its argument type
  (`base/docs/Docs.jl:136–147`, `base/runtime_internals.jl:538,562,1516,1573,1612`,
  `base/tuple.jl:717`).
* Check the two entries at `int.jl:672` field by field and look up the two
  keys. No record is exchanged or altered for this test.
