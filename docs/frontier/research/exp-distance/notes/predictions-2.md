# What would kill the claim

Written before the round two experiment, 2026-12-27 UTC.

Target the installed Julia 1.14.0-rc2 Linux x86-64 Float64 exp.
Start at its instruction bytes and read-only data. Decide all floating
operations and every return path in AnTT. The result should agree with
the round one all-split graph on every finite input in the model.
The usual ABI, a normal return from the runtime poll, nontrapping
nearest-even arithmetic, gradual underflow and stable memory are assumed.

Any one of these would defeat the claim.

- The bytes come from a fresh compilation or from another method.
- A byte or literal used on a reachable path is missing or differs.
  A single table word at the wrong address counts.
- The host or a handwritten list of basic blocks decides a result,
  a jump, an operand or an address in place of the instruction bytes.
- There is a finite input for which the machine takes a different
  observable path, loads outside the checked data, faults under the
  assumptions, or returns different bits.
- The checker needs a hole, a new axiom, a build or over two minutes.

A proof about the instruction subset still depends on its semantics.
The challenge includes finding mistakes in those semantics. A result
for one installed method does not cover other builds or all call sites.

## Second challenge, before comparing builds

Does the same byte interpreter cover the installed reference rc1 as
well as rc2, changing only the snapshot? A different instruction form
or a different expression after decoding would kill reuse as written.
Use Julia's exponential accuracy test inputs as a separate challenge.
A single input with different bits from the split graph on a certified
specialization breaks the application of the theorem to that execution.
Try a normal invocation without the CPU pin as a control. A difference
there would kill the stronger claim that the Julia version determines
the result.
