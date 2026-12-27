# One multiply-add explains seven changes in Julia’s own test

**Julia’s own accuracy test contains seven inputs where two settings of
the same Julia installation give different bits. Both pass.** On these
seven, splitting the last multiply-add gives the closer answer five times.
Fusing it wins twice. The other six fusion choices make no difference on
these inputs.

*Ran* — Give `println(exp(parse(Float64,ARGS[1])))` the test input
`0.3668358146773585`. On rc2 with `-C x86-64` it prints
`1.4431609538157724`. Drop just that option here and it prints
`1.4431609538157721`. The replay below checks the text in fresh processes.

## Start at the loaded bytes

*Proved* — [Certificate.antt](./src/Certificate.antt), `from_bytes`.
I suggested checking five jumps next. That was too timid. The same
[138-line interpreter](./src/Bytes.antt) handles three complete
snapshots of the Float64 exponential, including both sides of every jump.
For **every finite input** their modeled return values equal those of
the typed Julia graph with these choices.

| Installed Linux x86-64 method | Bytes including padding | All seven sites |
|---|---:|---|
| 1.14.0-rc1 with `-C x86-64` | 352 | split |
| 1.14.0-rc2 with `-C x86-64` | 352 | split |
| The same rc2 with the host default | 320 | fused |

They inherit the [first report’s bounds](REPORT.md), including 0.54 ulp
on the ordinary path, 0.77 subnormal units on the gradual path and the
two cutoffs. The two pinned snapshots even agree bit for bit for all
finite inputs despite differing machine code.

*Proved* — The trick is to run the bytes with the input left as a variable.
The interpreter computes addresses, register updates and branch targets.
At a branch it checks both continuations and keeps a conditional result.
An unknown instruction, missing load or unfinished arm rejects the run.
The checker reduces all three executions to expressions by computation
(`Certificate.antt:51–56`). The proof then checks the table index and
the 32-bit register read. The earlier disassembly model serves only as a lemma.

## Try to break it

*Ran* — I [wrote the failure conditions first](./bytes/KILL.md).
A fresh reviewer challenged the address calculations, signed comparison,
aligned mask load and flags. The claim that the Julia version fixes the bits
fails even on one machine.

From `docs/frontier/rfc02/round-1227/exp-distance`, run **`nice -n 19 taskset -c 17 bun bytes/run.ts`**.
This checks each loaded method, its 16 literal words and 256 table words.
It reruns the Float64 exp accuracy grid and tolerance from Julia’s
`share/julia/test/math.jl:427–443`. All 27,892 cases passed on each
method. The two pinned runs agreed throughout. The host differed in
[seven places](./src/Image.antt#L66). AnTT checked 300 declarations
including the earlier proofs, without holes or cached results.

*Proved* — `Certificate.antt:86–100` checks all 128 choices at each
disagreement. Only the table correction `muladd(H, kernel, L)` decides
between adjacent floats (`given/julia-exp.jl:216`).
[Score.antt](./src/Score.antt) bounds each winner’s error by
0.499 of their separation. It scales by a power of two, brackets the
remainder and uses Taylor bounds at both ends. The count over the grid
comes from the run. The comparison uses no measured value
for eˣ. Elsewhere the first site can decide the result
(`Witness.antt:35–39`).

*Read* — Julia’s assembly viewer
can quietly compile fresh code even when asked for the loaded version
(`share/julia/stdlib/v1.14/InteractiveUtils/src/codeview.jl:257–269`).
The [probe](./bytes/snapshot.jl) reads the selected code instance’s
entry directly. We still trust selection, capture and the small instruction
semantics. Assume the usual calling convention, a working stack and runtime
poll, supported hardware, nearest-even rounding, gradual underflow and no
traps. The theorem concerns return values.

## Build next

*Guess* — Make the execution target part of the definition of an exact
run. Give a numerical method two contracts. One bounds its error across
allowed choices. The other names its precise result for the selected
target. Start with the seven inputs as conformance tests. Let a fast
engine substitute a loaded method when a checked certificate connects
its bytes and data to that target’s graph. An accuracy tolerance alone
would approve both sides of every disagreement here.
