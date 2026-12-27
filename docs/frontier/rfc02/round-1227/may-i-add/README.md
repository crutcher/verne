# A promise about an extensible caller

The report is [one level up](REPORT.md). The small model here asks when a
caller can keep its proof as methods change. It also checks one example on the
RFC 02 definition. Nothing installs a compiler optimization or changes Julia.

## Reproduce the checks

From the repository root, use the desk's AnTT and Julia 1.14.0-rc2.

```sh
cd docs/frontier/rfc02/round-1227/may-i-add
ANTT=$HOME/.local/share/rattle-toolchains/3237c149/antt
J=$HOME/.local/opt/julia-1.14.0-rc2/bin/julia
export OPENBLAS_NUM_THREADS=1
nice -n 19 timeout -k 2 100 "$ANTT" check --no-cache -j 2 --process-memory 4GiB src
```

Check the **directory**. The module list in `src/Lib.antt` imports no proofs
by itself. The project uses the desk's Rattle paths and the local definition's
AnTT project. On a different machine adjust the mounts. If the definition's
ignored project file is absent, use the same sources in scratch space.
The following alternative leaves the definition untouched.

```sh
scratch=$(nice -n 19 mktemp -d "${EVAL_WORK:?}/ports-XXXXXX")
nice -n 19 mkdir "$scratch/definition"
nice -n 19 cp -R "$PWD/../../definition/src" "$scratch/definition/src"
nice -n 19 cp -R "$PWD/src" "$scratch/src"
nice -n 19 sed -e 's/"name": "own"/"name": "julia"/' -e '/"julia":/d' antt-project.json > "$scratch/definition/antt-project.json"
nice -n 19 sed 's|../../definition|./definition|' antt-project.json > "$scratch/antt-project.json"
(cd "$scratch" && nice -n 19 timeout -k 2 100 "$ANTT" check -j 2 --process-memory 4GiB src)
```

Each Julia command starts a fresh process. Stay in `docs/frontier/rfc02/round-1227/may-i-add`.

```sh
M=../../marks/programs
for order in LR RL; do
  nice -n 19 timeout -k 2 45 "$J" -O1 --startup-file=no --threads=1 hooks.jl "$order"
done
for file in property.jl context.jl "$M/type_property_error.jl" "$M/known_convert.jl" "$M/known_precision.jl"; do
  nice -n 19 timeout -k 2 45 "$J" -O1 --startup-file=no --threads=1 "$file"
  nice -n 19 timeout -k 2 45 "$J" -O1 --startup-file=no --threads=1 --compile=min "$file"
done
```

- `hooks.jl` installs methods in either order. It asks about the same tuple
  of device types at each stage, then calls back into the original world.
  The reported bit comes from `Base.infer_effects` with an explicit age.
  The last calls illustrate ambiguity separately.
- `property.jl` copies the reflection expression without its mark. The
  property supplies a different type's name object. The comparison uses
  primitive field access for both reads.
- `context.jl` calls the body behind the rationalization wrapper with one
  fixed world and two precisions. It also passes an instance of a new
  subtype to code in an old world.
- The other files belong to the [marks study](../../marks/README.md).
  Comparing compilation modes diagnoses a difference. Neither mode defines
  what Julia owes a program.

## What each check covers

| File | Question |
|---|---|
| [Policy.antt](src/Policy.antt) | Does an invariant survive new answers? When does one invariant suffice across a family of tables? |
| [Cut.antt](src/Cut.antt) | Given a finite cover of dispatch edges, which labels can invalidate this invariant? |
| [Hooks.antt](src/Hooks.antt) | For the fixed device pair, is safety equivalent to excluding two true replies together? Could independent checks allow both single extensions? |
| [Guards.antt](src/Guards.antt) | Do the two computed lists together decide safety for every deterministic Boolean pair? |
| [Devices.antt](src/Devices.antt) | For five images, does inspecting selected literal bodies predict both standalone hook calls and the whole caller's ending? |

`Devices` borrows the type declarations and module names of
[LengthImage](../../definition/src/LengthImage.antt),
including the throw builtin at index 150. It supplies its own methods,
heap and instructions. Each image has one initial event list and zero,
one or two additions. The checks compare `ours.choose` and the selected
literal bodies with separate executions. They also compare the two guards'
prediction with the full `connect` call, using a budget of 16 moves per
execution. A stop or exhausted budget cannot equal either required ending.
This is a calculation for those images. It establishes neither a lowering
from `hooks.jl` nor a general validator for arbitrary images.

See [the model notes](NOTES.md) for the precise scope and the conditions a
compiler would need. The files under `given/` are the supplied background.
