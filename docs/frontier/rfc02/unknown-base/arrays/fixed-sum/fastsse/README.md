# The baseline loop after inlining

The decoder maps the new encodings to register slots of the
[separate row kernel](../rows/RowIntel.antt). These byte-to-operation
mappings belong to the trusted instruction meanings. It checks the
allowed encodings for each precision, the first loads, transfers
and preservation of RAX, RCX and RDX.

[FastSSESim.same](FastSSESim.antt) runs the two programs in lockstep
from PC 47 and PC 0. In particular the inlined test of length against
32 agrees with testing the row count against two. At matching exits
the two results have the same operand tree and word count. That
lets [FastSSE.exact](FastSSE.antt) reuse both earlier horizontal
proofs even where the compiler has swapped operands.

Use the [main replay](../README.md). It regenerates FastSSEImage from
the two baseline short listings.
