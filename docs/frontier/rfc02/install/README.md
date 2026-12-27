# Install a Julia method in the proved interpreter

Run from this directory in a clean worktree on x86-64 Linux with Bun,
Julia 1.14.0-rc1 and the [toolchain](../../../TOOLCHAIN.md). Set
`EVAL_WORK` to an existing scratch directory. Set `JULIA` and `ANTT` to
the executables and `RATTLE` to its checkout if needed.

```sh
nice -n 19 bun install.ts f Int64 fresh.jl
nice -n 19 bun install.ts '~' Int64 base.jl
nice -n 19 bun install.ts chop3 Int64 loop.jl
```

The arguments are `NAME TYPES FILE`. Separate argument types with commas.
The jump writer takes one or two Int64 arguments. Use a trusted,
self-contained and deterministic Julia file.
It is evaluated in a fresh module with Base in scope. For a Base function
the file can be empty. The module keeps the example `f(x) = x*x + 1`
separate from the older `Main.f`. The loop calls a second function from
the file. Its helper takes an Int64 too.

Run one installation at a time. It edits the shared image, method list,
interpreter and world guards, and writes a binary target under `generated/`.
An error reports the stage and restores the previous sources. A repeat
with the same name, types, file name and bytes reuses the installed entry.
The command builds the requested target and its dependencies. After the
world changes, rebuild older binaries before using them in the new world.
The command prints the scratch paths, times and result. To check the
interpreter sources alone run `nice -n 19 bun ../stackless/lower.ts --check`.

## What is checked

[export.jl](export.jl) uses rc1 and the definition's exporter. It allocates
after the existing types, modules, objects and events. [extend.ts](extend.ts)
checks each old list as a prefix and keeps the old method bodies. The world
is the event count. Use checkpoints only within the same build.

[lower.ts](../stackless/lower.ts) generates the names, instructions, dispatch
and checkpoint cases. The proof starts at the exported image. It checks
the definition's choice of method, including its full entry frame.
[second-method](../second-method) follows unknown inputs to the return.
For loops the writer uses [emit](../emit)'s paths between loop heads and
calls. Rattle checks each jump against the definition with arbitrary
callers and heap. The driver requires a real jump and compares both modes
at every budget through two moves past the end. It checks the result type
and bits against rc1 on edge inputs.

This is a small fragment. It needs a fixed cost that the scanner can
discover, supported word operations and globals, and a representable
checkpoint. It does not prove the exporter, equality with Julia itself
or progress on other programs.
