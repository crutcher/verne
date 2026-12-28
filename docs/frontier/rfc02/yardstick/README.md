# Running a Julia script against the definition

The yardstick compares one script in a clean Julia with the same script
as data for [the definition](../definition/README.md). Each needs a fresh
process. A script may make bindings, methods and files. Run only trusted
inputs.

## One example

Use Julia 1.14, Bun, the project's Bazel setup and the Rattle checkout.
From the root, set `JULIA` to the Julia executable and `EVAL_WORK` to a
scratch directory. The stage called `rc1` uses the executable you selected.
It keeps two runs. These steps make one image and run it.

```sh
root=$PWD/docs/frontier/rfc02
work=$(mktemp -d "$EVAL_WORK/statement.XXXXXXXX")
mkdir "$work/in"
printf '%s\n' 'x = 0; try eval(:(begin x = 1; error("bad") end)) catch; end; println(x)' >"$work/in/P07.in"
export NPROC=1
python3 "$root/yardstick/yardstick.py" rc1 "$work"
python3 "$root/yardstick/yardstick.py" export "$work"
bazel build //docs/frontier/rfc02/evaluator:evaluator_unproved
bun "$root/evaluator/count.ts" images "$work/project/src" --cores 1 --out "$work/count"
cat "$work/count/table.tsv" "$work/count/answers/P07.json" "$work/rc1/P07.json"
```

Expect `1` followed by a newline and a normal return.
The direct records store stdout and stderr as bytes. A successful count
requires the ending and streams expected by the image, and the same
streams and exit status as two direct runs. See [the comparison
rules](../evaluator/README.md#direct-runs). A wrapper can agree with
its image while losing part of what the script did.

The saved collection lives in `$HOME/src/crutcher/verne-yardstick` on
the research machine. For historical runs use `corrected/images` and the replacements in
`corrected-x86-64/images`. Each has a sibling `rc1` directory.
For the current definition re-export the corresponding inputs. The old
images lack the [index of omitted methods](../definition/README.md#checking-a-method-choice).
Start with a fresh directory after each change. The stages reuse existing
results. See [the log](LOG.md) for earlier measurements.

## Where the work happens

Names starting with D select documentation prompts. Separate them with a
line holding only byte 1. [show_inputs.jl](show_inputs.jl) runs each prompt
and remembers each successful value in `Base.MainInclude.ans`. A semicolon
suppresses display. If evaluation throws, the driver skips the assignment. The lowerer and
the replay driver do the same. This is still a prompt driver with limited
display and parsing rules, without a terminal or interactive soft scope.

[lower.jl](lower.jl) records one step per statement before it runs. It also
records Main's binding order, including slots reserved by forward references.
[The script launcher](../definition/tools/script.jl) and [wrapped.jl](wrapped.jl)
keep the tools and entry point in a module with no binding in Main. Even a
program that reuses `Export`, `Prelude` or `t001` can choose its own order.
The reader reserves that order before decoding global references. Definitions
in the requested world decide which private names are visible. Public
declarations set flags shared across worlds.

An eval inside the program can ask for one more lowering. The reply supplies
the syntax and its code. The definition checks the syntax and enters the
code. It stops without a matching reply. The host trusts Julia to lower
correctly. It cannot replay an arbitrary macro's effects during lowering.
The script lowerer checks the method Julia calls at expansion time.
The check also sees calls produced by other macros. For a program's
own methods it accepts straight-line construction of syntax from
literals, globals and arguments, including quoting, escaping and
splicing a tuple of arguments. It also accepts simple literal output
that the wrapper can replay. A helper call, mutation, branch or foreign
call outside this small language is refused before execution. Even a
pure helper can be refused. This rule needs no inventory of locations
a macro might change.
A script that calls `gensym` at run time is refused during export.
Even library macros such as `@view` can advance the process counter,
whose initial value and changes the image cannot reconstruct.

This check relies on Julia 1.14.0-rc1 and
JuliaLowering’s macro entry point, ordinary name lookup, the original
library operations and trusted setup. It trusts system and standard
library macros, with restrictions on evaluating conditions in
`@static` and initializers in `@enum`. It still checks the world,
task RNG and serializable Main variables around expansion. It cannot
see every effect of trusted code, such as a change in a library cache
or an external file. Setup is loaded separately in each process and
must be repeatable. Compare against the original script as well.
A separate call to `macroexpand` can invoke one macro in Julia when its
result needs no scope reconstruction. A blank module can receive definitions.
The full module loader, nested expansion and arbitrary source includes
remain outside this path.

## Script shutdown

Returning from the last statement and leaving it with an uncaught error
both run exit hooks. The lowerer records whether the hook stack changed.
If so, the wrapper calls Julia's own `Base._atexit` in the last world
with status zero or one. On error it then throws the original exception
again. The newest hook runs first, including hooks added during shutdown.
The exporter restores its own hooks after each trial. It rejects changes
during setup, hooks left pending by a completed script and discrepancies
such as a missing backtrace from a throwing hook. An explicit `exit`
still takes the process exit path. These rules apply to whole scripts.
