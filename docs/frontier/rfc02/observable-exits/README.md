# What a faster program must keep besides the answer

**An interrupt can tell two programs apart for good, though they give the same answer.** In [interrupts](../interrupts), `x*x + x*x` and a version that computes the square once give the same bits for every `Float64`, one of them in a move less. An interrupt after three moves ends the slower one with an exception, and comes too late for the faster one.

Can that be repaired by letting one of them run a little longer? **No:** whatever inputs each gets after that, and however many, one ends with the exception and the other with the answer (`permanent` in [Cuts.antt](src/Cuts.antt)). Behind it is a general rule: once a program has ended in [our definition](../definition), more inputs change nothing at all (`stable`). Both are proved of the definition; Julia isn't part of it.

## Five things in Julia that a replacement can miss

These were run on rc1. A cache or an optimizer that looks only at what's on the left goes wrong by what's on the right:

| Looks at | Misses |
|---|---|
| the methods that exist | `length(s)` of a global `s` calls another method after `s` gets a new value |
| the types of two operands of `!=` | what `==` does with them, which `!=` calls |
| the declared type of a result | `f(x)::Int` with an `@generated` body returns `1.5`, and throws an `InexactError` with `--compile=min` ([generated.jl](generated.jl)) |
| whether a `finally` stands around an `@goto` | it's refused, but not if a function inside has a label of the same name. Then the `finally` is skipped |
| the scope that a task holds | after a write to that internal field, a read in the same function still sees the old value, and a read in another function sees the new one ([scope.jl](scope.jl)). No program should write there |

The first four are in [cases.jl](cases.jl) and generated.jl. That they are as Julia wants them isn't said.

## Run it

Set `RATTLE`, `ANTT` and `JULIA` (1.14.0-rc1). It takes about half a minute.

```sh
bun docs/frontier/rfc02/observable-exits/check.ts
```
