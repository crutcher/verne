# Compiling a lowered loop

[compile.ts](compile.ts) takes [listings of Verne’s installed
code](../bench/ir) in the order given in [cases.tsv](../cases.tsv). It
emits one Rattle module. Each accepted loop has its own function. Its
loop variables are machine words and booleans. The benchmark builds
this module ahead of time and calls it when the interpreter reaches
the loop head.

From this directory, inspect the module or run the checks with

```sh
nice -n 19 bun compile.ts ../bench/ir
nice -n 19 bun test ./compile.test.ts
nice -n 19 bun ../bench/run.ts --check
```

The first command writes Rattle to standard output. The second checks
the analysis in Bun. The third uses the [benchmark toolchain](../bench)
and compares Verne states.

## From jumps to branches

Cut the single backward edge and follow the remaining edges from its
target. Keep the paths that reach the cut. A branch off these paths
stops the compiled loop at the **start of the current iteration**.
The ordinary listener can then observe the return, break or failure.

Follow each retained path symbolically. A read of a slot before its
first assignment makes it a live input. Take the union over paths.
Check the tags of those slots at entry. Each path must leave the same
tags there. An SSA read needs its definition on that very path in this
iteration. Other slots may change type. For instance, Collatz leaves
either an integer or `nothing` in slot 7.

The emitter shares common prefixes and generates a branch at each
split. Each leaf has constant costs. For example, the two gcd paths
cost 20 and 23 turns. A countdown iteration costs 14 fuel and 19
listener turns. Its call to `>` runs five statements of body 128,
starting with its caller’s remaining fuel. The caller gets that fuel
back. The compiler checks the peak requirement at each such call as
well as the cost to the caller and the remaining listener window.

## Returning to the interpreter

A completed path saves its entry words, fuel and iteration number.
Only the latest entry per path survives. The generated code replays
these iterations in chronological order through `s_listen`, restoring
their live inputs and fuel just before each replay. Each saved path
writes the same set of cells each time it runs. This retains the last
write to each slot and SSA cell, even when the final iteration takes
another branch. Replaying `>` also performs the lookup that can grow
the type store and populate the cache.

`jump` returns the number of completed backedges, the listener turns
skipped and the listener turns replayed. The caller charges both kinds
of turn. An unsuccessful guard or no complete iteration
gives three zeros and leaves the state unchanged.

## Scope

* The installer binds the case number to a fixed source and lowered
  listing on the pinned small Base. The generated code checks body 167,
  world 217, the head, room for a call and a quiet frame. It assumes
  this installation stays fixed. The printed form of a statement is
  useful here only with the known inputs and exporter.
* Supported calls use two Int64s and `+`, `-`, `*`, `&`, `|`, `==`,
  `<`, `>`, `div` or `%`. Two Bools can use `==`. The first three
  arithmetic operations wrap. Comparisons, quotient and remainder
  use signed words. Division errors return control to the interpreter.
  Only `>` needs a Julia method call in this installation.
* Unsupported instructions on a retained path decline the loop.
  The number of paths can grow exponentially in the number of
  branches. The emitter reserves one record per path and scans the
  records once per replay. This approach suits small bodies.
* The generator and emitted Rattle are experimental. The benchmark
  uses an unproved build. The [replay theorem](../Replay.antt) states
  the conditions on overwrites separately.
