# Independent checks for a Julia export

Run `nice -n 19 bash docs/frontier/rfc02/round-1227/check-an-image/run.sh` from the project root. This uses Julia
1.14.0-rc1, AnTT and the Rattle library at the paths in `env.sh` and
`run.sh`. Set `EVAL_WORK` to an existing scratch directory. The script
prints the path of the generated AnTT project. Only trusted Julia programs
are suitable. Loading them runs their top-level code.

The exporter supplies ordinary images. A separate process loads each source
file again. It asks Julia for the methods in the lists at the end of
`env.sh`. Each question has a module, a function name and concrete argument
types. The receiver is implicit in that spelling. For example, to print a
claim against an image whose module is SmallImage, run

```sh
source docs/frontier/rfc02/round-1227/check-an-image/env.sh
julia_rc "$own/reflect.jl" "$own/cases/small.jl" SmallImage Main.pick:Int64
```

The expected answer comes from rc1, including each lowered statement and
the static arguments. Inspect the generated Narrow and Broad modules for
the tickets and the independent checks of all global operands. The script
also checks an actual unanswered request against the small image. It
requires rejection at the method proof and the incorrect fallback in the
diagnostic. This negative query stays outside the final proof project.

A ticket alone gives no assurance about where its expected answer came
from. Regenerate the modules, check them as a whole and prove the desired
run using exactly that image and those rows. Checks.antt shows how. Only a
finished run constitutes coverage. A stop, a proof error or exhausting the
move budget gives no certificate of completion.

This experiment handles ordinary calls on singleton functions and scalar
Bool and Int64 arguments. It supports a small lowered language, constant
function references and two integer intrinsics. It assumes a fixed world
and does not check the identity or source locations of methods. It is not
a verifier for arbitrary Julia, arbitrary AnTT source or ambient process
state. The mutation examples in Changed.antt and snapshots.jl show why a
different check is needed before trusting a starting heap.

## Reading the other probes

The same command compares five observations on `cases/world.jl`.
`observations/fresh.jl` asks rc1 about live variables and the order
returned by `jl_module_usings`. It then calls the entry once.
`observations/Questions.antt` queries the exported bindings, the order in
`used_by` and the return label. The two order bits can both be zero or
both be one in the image, depending on module numbering. This probes
loss of ordering information. It does not establish a different Julia
return value due to that loss.

`observations/check.sh` also runs each function of `cases/warn.jl` in its
own process. It compares file descriptor output with the batch of rows
from the exporter's `--alone` option and the stderr of that whole process.
The programs do no output during setup. The harness expects the current
defects to reproduce. A future repair should change those expectations.

The method check assumes identical load-time definitions in all
processes. In particular, programs must not depend on the helper modules
present in Main, arguments, working directory or the source path used
by the loader. The script checks ordinary calls only. It does not run a
hostile or untrusted program safely.
