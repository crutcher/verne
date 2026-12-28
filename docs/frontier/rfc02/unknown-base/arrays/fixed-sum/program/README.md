# Linking the machine programs

`Installed.exact` takes the row subroutine and its proof
`Link.Certified`. For every signed 64-bit length, target, precision and
heap with a read-only array view, it proves both existence and uniqueness
of the pair consisting of the reference word and the incoming heap.

* `Nodes.execute` runs each decoded dispatcher. The two recursive calls
  have half-open intervals and decreasing fuel. `Nodes.exact` uses
  `room d = 2^d` to rule out exhaustion. An invalid path or any failed
  call gives no trace.
* `Link` joins the actual traces. In the split case the instruction
  adds right to left. Commutativity of reference addition accounts
  for that operand order. In the extra case the serial remainder is
  the right operand. It can be a single word.
* `Installed.Results` uses the decoded entry action and its return
  continuation. Empty and singleton inputs bypass arithmetic.
  Otherwise `Top.Joined` guarantees an arithmetic root. Each addition
  can return any NaN payload allowed by `Kind.eval`. Only the wrapper
  normalizes the final NaN. The reference evaluation witnesses that
  at least one result is possible.

The relation models a stable read-only input with private stack and
registers. Its heap statement holds at this instruction boundary.
It assumes correct decoding, the processor and call semantics, and
the live code, buffer, stack and runtime conditions described by the
component proofs. It does not verify the runtime or arbitrary aliases
of the stack into the heap.
