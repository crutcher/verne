# Floats: which NaN, and where Julia has two answers

Julia's interpreter asks a C function for a float operation, compiled
code the processor. They agree on every number. They don't always agree
on the bits of a NaN, or on an integer that a number doesn't fit.

* Where both give the same NaN, the definition gives it too. An operand's
  NaN goes through, the first of several, made quiet. An operation that
  has no answer, such as `0.0 / 0.0`, gives a negative NaN. The definition
  used to give one positive NaN for all, so `signbit(0.0 / 0.0)` was wrong.
* Where they differ it stops: a signalling NaN in `ceil`, `floor`,
  `trunc`, `rint`, `min`, `max` or as the last operand of `fma`, and for
  `Float16` also in `-`, `abs` and `copysign`; two NaNs in
  `fma` or `muladd`; any NaN in an operation of `@fastmath`; `min(-1.0, NaN)`
  and `max(1.0, -NaN)`, of which compiled code changes the sign; and
  `fptosi` or `fptoui` of a number that doesn't fit.
* `set_zero_subnormals(true)` stops. Before, the definition said that the
  processor can't, and went on with IEEE's arithmetic.

[The rule](../../floats/nans.jl) is asked against rc2, interpreted and
compiled, for 13,644 calls. The same rows and 576 conversions are then
asked of `Floats.antt` itself. From RFC 02:

```sh
julia --startup-file=no definition/tools/floats/nans.jl DIR/src/Rows.antt
julia --startup-file=no -C x86-64 definition/tools/floats/nans.jl
```

`DIR` is a project with the definition as `julia`, such as
`project("unknown", {julia: …})` of [find.ts](../../../../evaluator/find.ts) writes.

With Julia 1.14.0-rc2 A02, A04, A06 and A08 are right, and A01 and A03
stop. A05, A07, A09 and A10 have no image: the exporter runs a program in
Julia's interpreter first, and that differs from Julia.

Not covered: `@fastmath` may also compute in another order, and a constant
that LLVM folds may be another NaN. `muladd` rounds twice, as rc2 does with
`-C x86-64`; on a newer processor it may round once.
