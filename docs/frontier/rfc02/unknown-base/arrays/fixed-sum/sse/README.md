# SSE row kernels

`SSE.exact` checks the x86-64 baseline at both precisions. For every
block base b, 1 ≤ q ≤ 64 and input, the interpreter returns an addition
tree within 90 control-flow rows. Evaluating that tree gives the bits
of `Fixed.join 4 b 1 (q - 1)`, the sixteen columns on the first 16q
words of this block. The model uses byte offsets relative to b.

`SSELane.Col` relates each lane in a live vector register to its
strided prefix. In `SSE64` PC 96 adds one row to eight two-word
registers. In `SSE32` it adds two rows to four four-word registers.
The second row has its operands reversed. PC 192 deals with a possible
last row, including the special path for q = 2. Both reductions exchange
operands during the final shuffle. The proofs invoke commutativity of
the RFC addition on bits. No associativity law is used.

This theorem starts with the decoded control-flow rows. Instruction
meanings, correspondence to live code, machine NaN handling, and
allocation of the surrounding block belong to the enclosing argument.
To check both loops from the assembled fixed-sum project, run

```sh
nice -n 19 "$ANTT" check -j 1 --step-limit 400000000 --memory-limit 2GiB --process-memory 3GiB src/SSE.antt
```
