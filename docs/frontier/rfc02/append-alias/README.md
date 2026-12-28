# `append!(a, b)` can copy an unassigned slot when `b` shares the storage of `a`

`a` is a vector of one element in the last slot of a `Memory{Any}` with eight slots. `b = reshape(a, (1,))` is another array on the same slot.

| In Julia 1.14.0-rc1 | `a[1]` afterwards | `a[2]` afterwards |
|---|---|---|
| `append!(a, a)` | 42 | 42 |
| `append!(a, b)` | 42 | **unassigned** |

`append!` first makes room, then copies. Here it makes room by moving 42 to the front of the same memory, and it clears the old slot. `a` knows its new place, but `b` still points at the old one.

**Julia promises nothing else:** the help of `copyto!` warns of arguments that share memory. The help of `append!` doesn't. It matters to whoever writes `append!` anew: a header can't be replaced by its address, and the source can't be copied before the vector grows.

## How far each part goes

- **Ran, for 1 to 32 slots:** [cases.jl](cases.jl) runs both calls in Julia for each size, with the element always in the last slot. From 4 slots on, the second gives an unassigned slot. Below 4, `append!` takes new memory, and both give 42.
- **Proved, for eight slots only, and in a model:** `alias-append` in [Choices.antt](src/Choices.antt) has the table above for every stored value. The model in [Growth.antt](src/Growth.antt) was written by hand after `_growend_internal!` in Julia's `array.jl`. It isn't [our definition](../definition), and nothing proves that it is Julia's code.
- **Proved in the model for every size:** growing at the end keeps the elements that the vector had (`tail-keeps`), and what grows into new memory leaves the old one as it was (`isolated`).
- **Also in the model:** how much spare room a first `push!` leaves can be seen later without asking for it, because an older header does or doesn't share the storage (`distinguishes`).

**What isn't covered:** other places than the last slot, vectors with more than one element, elements that aren't references, and other versions of Julia. The model counts slots with numbers that don't overflow.

## Run it

Set `RATTLE`, `ANTT` and `JULIA` as in [check-experiment.ts](../check-experiment.ts). It takes about ten seconds.

```sh
bun docs/frontier/rfc02/append-alias/check.ts
```

64 calls in Julia pass, and 53 declarations are admitted, without holes.
