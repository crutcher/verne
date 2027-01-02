# Boot Julia: define what Julia writes in C, and run the rest as a file

**A proposal with a working toy, not a decision.** Julia's parser, its lowerer and `Base` are Julia programs. So
Verne could define only a small kernel, which is what Julia itself writes in C, and take everything above it from
Julia's own source, as lowered code that the kernel runs. A toy kernel of about 450 lines of Julia does this today:

| Run as data | Conformance programs (`run` and `unsupported`, 204) that end and print as native Julia | Steps for one program: median, nine in ten under |
|---|---|---|
| `Base` | **203** | 25,000, 263,000 |
| `Base`, the parser, macro expansion and lowering | **202**, and one cut off at 200 million steps | 4.1 million, 23 million |

- The 33 programs in `unsupported`, which Verne refuses today, are among them, and all 33 agree both ways.
- The one that differs both ways is `run/intrinsics`: one bit of a NaN, whether it is quiet.
- The one cut off is `run/many_methods`, a file of 2,015 lines.

**Julia's own test files** ([suite.txt](suite.txt)): 48 of them, with `Test` and `Base` as data and 45 seconds each. 42,574 tests passed and 35 failed. 19 files ran to their
end, and 17 of those gave exactly native Julia's counts. The rest were cut by the time limit. The failures:

- 10 count allocations, which here are the toy's own.
- 13 are in `worlds.jl`: numbers of the world counter, which the toy's own definitions move on, and the host's caches of compiled code.
- 12 are in `staged.jl`: what a generator may not do. The host runs the generators.

The reference is Julia 1.14.0-rc1, `julia -O1 --startup-file=no`. A step runs one lowered statement.

This picks up two spikes: #103, which surveyed what loading `Base` needs, and named `boot.jl` and the start of `Base` as the first upstream code
to load; and the horizon goal in [SPEC.md](../../SPEC.md) that it served (#101).

## Two halves, and we'd build one first

| | `Base` as a file | The parser and lowerer too (all of this page) |
|---|---|---|
| What arrives together | Arrays, `Dict`, strings, `sort`, `show`, error texts | Macros, quoting, and every corner of syntax |
| What it replaces | Builtins by name, printing, a prelude of our own | `lexer`, `syntax`, `ast` and `lower` as the *definition*: 64,000 lines, most of them specs and proofs |
| A small program, at the machine's 385 ns a move | about 10 ms | about 1.6 s |
| Needs the other half | No. `Base` calls the lowerer at run time for a struct's default constructors, which Verne's `lower` makes already | Yes |

**We are trying the first half now,** on a research branch, with Verne's own front end in front. Everything it needs,
this page's proposal needs too. So this pull request stays in Float: it keeps the larger idea, its evidence and
the toy in one place, until the first half has shown whether the kernel can be ours.

The times are estimates: steps, times what a move of `verne --machine` costs on a plain loop. Loading the file isn't in them.

## What the kernel is

[`BootKernel.jl`](BootKernel/src/BootKernel.jl) holds a stack of frames. Each frame has its lowered code, a place in it,
slots, values, open handlers, the exceptions being handled, and a world. A step runs one statement: an
assignment, a jump, a return, a call, `new`, or the entry and exit of `try`. A call finds a method and pushes a
frame. It has no function of `Base` in it: `println` is a method whose code it runs.

That is the shape of Verne's own machine ([design/machine.md](../../design/machine.md)), over the same `CodeInfo`.

**What it borrows from the host Julia** is what a kernel of our own would have to define. It counts each loan by name
([loans-base.txt](loans-base.txt), [loans-front.txt](loans-front.txt)):

| Over all 204 programs | `Base` | All of it | In #103's survey of the whole of `Base` (1.13.5) |
|---|---|---|---|
| Forms of statement | 18 | 21 | |
| Builtins | 45 | 46 | 52 used |
| Intrinsics | 59 | 60 | 86 used |
| C functions and globals | 48 | 61 | about 728 |

**Larger programs need more C functions, and hardly more of the rest.** Over 15 of Julia's test files, an earlier version of this kernel borrowed 195 of them: 29 of GMP, 10 of PCRE, and about 45 for files and the system, with 54 builtins and
71 intrinsics. So the table to specify is nearer 250 rows than 170, and some of it can wait behind one interface.

The other loans aren't in the counts: values and their layout, memory, the choice of a method, and exceptions made by the
host. And three things are handed over whole:

- **generated functions:** the host runs the generator and lowers what it returns (37 programs with `Base`, all with the front end);
- **`return_type`:** the host's inference answers it (5 programs, and 89). This is RFC 06's question (#922);
- **`@cfunction`** (none, and 15).

## What it would mean for Verne

- **The definition gets smaller, and closer to Julia.** It is the machine, types, dispatch, the heap, and a table of builtins,
  intrinsics and C functions. The rest is Julia's own code, with a hash.
- **Two answers to compare, from the first day.** Verne's `lower` can be checked against Julia's own, run as data over `Base`'s files, and the parity
  work (#368) keeps its value as a fast path.
- **A new version of Julia is a new file,** and Julia's own test files (#120) become a score.
- **The front end that Verne has stays in use.** It is over a hundred times faster than this one: `verne` runs 141 of the `run` programs whole
  in 1.5 s. It would stay as the way programs come in, and stop being what lowering *means*. Its theorems would then
  say that the fast path does what our spec says, and tests that our spec is Julia's.

## What it costs

- **The front end would have a hash, and no theorem.** Today `lower` returns exactly `specs.lower`, and SPEC.md says that lowering is part
  of the definition. Here the definition is Julia's program, and nobody has proved anything about it.
- **Julia's bugs come with its code.** A fix under [ADR 0001](../../../adr/0001-fix-proven-julia-bugs/README.md) becomes a patch to the file.
- **It is slow** until fast code stands in for the methods that matter, each with the method's own meaning as its contract.
- **C functions join the definition.** SPEC.md lists `ccall` as not a goal for now. These would be specified operations, about 60 for small
  programs, and not a way to call C.

## What the toy doesn't show

- That values, `Memory`, method choice and those tables can be **ours**. It shows only that the control part is small.
- That raw addresses can be specified. `Base` reads a string's bytes through a pointer, and turns pointers into integers.
- **Tasks.** The kernel can't switch them. So its output has to go to a file: into a pipe, Julia's `println` waits by switching tasks, and the
  run fails.
- Whole runs of Julia's larger test files, which need a faster kernel.

## What would settle it

1. **Answered:** does Verne's own `types` and `dispatch` choose the method that Julia chose, on the choices these runs make? For 1,710 of 5,588 distinct
   choices (31%), and never wrongly: all 91,068 single tests that they decided agree with rc1. They mostly lack a "no": `sub_env` answers yes or gives up, and nearly every test in a real run is a "no". `ir` can hold 76% of the methods whole.
   Counts and scripts are on the branch `spike/rfc02-choices`, in `docs/frontier/reviews/02/choices`.
2. The same kernel in Rattle, with values, memory and method choice of our own, on `Base` alone. We'd drop the idea if fewer than
   half of the programs run.
3. Then the parser and lowerer on that kernel, and only then the question of which front end is the definition.

## Running it

```sh
cd docs/frontier/boot-julia
C=../../../tests/conformance
python3 check.py --julia JULIA --mode base  --loans $C/run $C/unsupported   # about half a minute on 16 cores
python3 check.py --julia JULIA --mode front --loans $C/run $C/unsupported   # a few minutes
```

`JULIA` is 1.14.0-rc1's binary. Each program runs in a process of its own, once by the host's `include` and once on the kernel. Compared are standard
output and the first line of the exception that ended the program. Warnings go to standard error and aren't compared. It exits with 1, for the NaN.

One of Julia's own test files, with its counts on the last line of `out` (`native` in place of `base` runs it on the host):

```sh
JULIA_LOAD_PATH=@stdlib:$PWD JULIA -O1 --startup-file=no suite.jl base JULIA_DIR/share/julia/test/namedtuple.jl 45 > out
```
