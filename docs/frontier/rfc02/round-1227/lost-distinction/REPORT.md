# A wrong optimization passes for every Boolean

**Check what the exporter merged before trusting #3154.** The optimizer
and the exporter can lose the same distinction. Even the whole image,
both reference answers and the optimized instruction together can fail
to distinguish these two programs.

```julia
const A = Tuple{T,T} where T
const B = Tuple{T,T} where T    # the other program says const B = A
const AV = A.var
branch(p::Bool) = (p ? A : B).var === AV
```

*Ran.* The [alias](./alias/pick.jl) and [independent
binder](./distinct/pick.jl) programs each call `branch` on both
inputs. Julia 1.14.0-rc1 optimizes both bodies to `return true`. With
`--compile=min`, the alias always gives true and the independent case
returns p. The stock exports differ by just **one comment** on false.
The exporter's interpreter got false and compiled Julia got true.

*Proved.* [Collision](./src/Collision.antt) checks equality of all
five exported values. No yes/no checker of image, call list and plan can
accept one and reject the other. *Read.* The exporter deliberately keeps
the compiled answer and comments on disagreements
(`definition/tools/export.jl:727–740,1143–1149,1353–1371`).

## A check that still catches it

**Swap the arms and negate the input.** *Proved.* In a larger test
[Compare](./src/Compare.antt) checks that `branch(p)` and
`opposite(!p)` agree in both lowered images below. Julia's two optimized
bodies disagree on **every** input. This catches the pair even before
deciding which answer is right.

*Ran.* [keep.jl](./keep.jl) adds the sequence of variable objects
to the exporter's identity key (`definition/tools/export.jl:154–159,185–215`).
*Proved.* [Images](./src/Images.antt) checks that only B and one
nested constant change in the entire image. [Trace](./src/Trace.antt)
checks the same method winners, world, static parameters and type
encodings. On false the **raw** type argument to `getproperty` differs.

*Proved.* Both sides dispatch before the optimized instruction replaces
the selected body. For each all-input success the whole state agrees
at return to an arbitrary caller, stack tail and caught exceptions.
The initial heap is fixed. [Score](./src/Score.antt) checks each
of 25 chosen returns against two fresh rc1 runs.

| Lowered image | `return true` | `return p` | Matches compiled | Matches `--compile=min` |
|---|---|---|---:|---:|
| Stock | Both inputs | True only | 18 | 13 |
| Variables kept | True only | Both inputs | 18 | 25 |

## Why the distinction matters

*Ran.* `A === B` but `A.var !== B.var`. Julia infers that
`samevar(x,y) = x.var === y.var` is consistent for two UnionAlls.
A [dynamic caller](./equality.jl) gets true and false in one world
for `(A,A)` and `(A,B)`, which compare identical. *Proved.*
`Collision.inconsistent` checks that counterexample on the repaired image.
*Read.* rc1 defines `===` by indistinguishability and `:consistent` by equal outputs on such inputs
(`base/operators.jl:327–335`, `base/expr.jl:635–667`). It pairs binders
when comparing closed types but compares exposed variables by identity
(`src/builtins.c:216–233,331–346`).

*Ran.* [wire.jl](./wire.jl) reads no fields. Serializing those
pairs directly takes 40 and 54 bytes. Choose by a Boolean first and both
take 40. Minimal compilation preserves the distinction.

*Read.* In `docs/frontier/rfc02/round-1227/lost-distinction/given/`, `think-bridge.md:42–50` fixes the image
and `bold-plan.md:97–102` leaves export outside the proof.
`think-names-round2.md:35` suspects lost import order. No import is needed.
`think-rulebook.md:3` suggests testing agreement first.

*Ran.* In [seven lines](./tiny.jl), changing which caller gets one
`code_typed` query first flips both answers. *Read.* The history cases
in `think-upgrade-round2.md:29–41` and `think-subtyping.md:89–95` involve
a method edit and type construction respectively. The float reports are
compatible. `think-wild-round2.md:3` adds choices to the fixed policy
in `definition/src/Floats.antt:151–161`.

*Guess.* Check variable sharing across all roots. Save interpreter
disagreements as data. Challenge each accepted branch with its reverse.

*Ran.* From the root, including AnTT without cache or holes. Proofs
start at data. Julia, export and the IR reader remain trusted. Definition
paths start at `docs/frontier/rfc02/`.

```sh
nice -n 19 taskset -c 0,1 bun docs/frontier/rfc02/round-1227/lost-distinction/check.ts
```
