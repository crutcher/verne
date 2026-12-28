# Advance two child blocks together

The native [caller](../pair/Both.antt) gives `united(a,b,c,j,k)`
two starting indices b and c. Both banks consume j words and the left
bank consumes k−j more. The difference can only be zero or sixteen.
Two independent cursors check every data load. The columns of each
bank have separate prefixes and their own four-level join.

[United.exact](United.antt) returns the two reference expressions
in order. Float32 leaves the results in XMM0 and XMM1. Float64 packs
them with VUNPCKLPD and stores the pair through the private return
address in RAX. [DualIntel](../pair/DualIntel.antt) reconstructs
the stack slots and the two calls that append the tails.

Use the [main replay](../README.md). It checks both kernels against
the installed native bytes. The instruction projection assumes a valid
vector, a private writable result buffer and the Julia calling convention.
