# Issues worth filing, in order

## 1. Test the part of Julia’s exponential where the answer rounds twice

*Read* — In rc2 `share/julia/test/math.jl:427–443`, the broad accuracy
grid for Float64 `exp2` starts at `log2(floatmin(Float64))`, exactly
−1022. Smaller inputs take the extra scaling path in
`base/special/exp.jl:222` down to the zero
cutoff. The grid misses this whole interval. A tolerance of 1.2 units
would also miss the distinction below. The same file at lines 509–515
compares integer and Float64 calls across this interval. Those inputs
miss the noninteger tie below. This is a coverage issue.

*Ran* — On this rc2 installation, run this with `-O1 --startup-file=no
--threads=1`, with and without `-C x86-64`.

```julia
x = reinterpret(Float64, 0xc08ff00b3c00164e)
y = exp2(x)
println(string(reinterpret(UInt64, y), base=16))
println((BigFloat(y) - exp2(BigFloat(x))) * big(2)^1074)
```

*Proved* — [Double](../second/src/Double.antt) gives a lower bound
of 0.760673 units for the result ending in `90` and an upper bound of
0.239327 for `91`. Changing the last fusion switches the neighbor.
Both meet the current tolerance.

*First step* — Add this case, both neighbors of each cutoff and a strip
of inputs around every change of table row just below −1022. Compare
in units of 2⁻¹⁰⁷⁴. Track agreement with a named target separately.
*Stop* if the upstream suite already covers the same branch and catches
this bit change. Retain the witness for our conformance tests.

## 2. Check a family of numerical methods with one theorem

*Proved* — Both typed graphs accept [generated budgets](../second/budget.ts).
The table, degree-five cancellation and scaling argument carry over.
*Read* — [The adapter](../second/port.ts) edits proof text to put
those numbers in place. It still knows the register numbers, how to
interpret the residual and where each inequality belongs.

*First step* — State one theorem parameterized by the reduction identity,
a polynomial and a packed table. Make the search write data. Require a
replay for both current methods with the same theorem text. Then freeze
that text before trying the next unseen reduction. Include [the failed
old allowance](../second/src/Miss.antt) as a rejection case.
*Stop* enlarging the abstraction if the third instance needs bespoke
changes to the shared arithmetic proof. Keep the independent table
and polynomial checkers.

## 3. Decide what a foreign call may observe after a numerical substitution

*Ran* — [flags.jl](../second/flags.jl) clears status flags before
each call. On pinned rc2, `exp2(1024.0)` and `exp2(floatmax())` both
return +∞. The caller reads `0x20` and `0x29` respectively. A warmed
identity control reads zero. *Read* — Linux x86-64
`/usr/include/x86_64-linux-gnu/bits/fenv.h:23–44` identifies the
additional bits as invalid operation and overflow. The arithmetic precedes
the checks (`base/special/exp.jl:209`).

The byte theorem gives a return value. An engine that immediately returns
infinity could change a later observation. Julia need not promise these
flags for this distinction to matter to a claim of exact reproduction.

*First step* — Write a two-call conformance test with `fetestexcept` and
declare what an engine may substitute across such a call. *Stop* at a
documented refusal if observing the floating-point environment is out
of scope. Avoid charging every numerical proof for flags in that case.

All measurements and proofs replay with the command in
[round 3](round-3.md). The proposals are *guesses* about the best next work.
