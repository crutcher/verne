# The original three-argument folds

Run `bash run.sh tag` from the [parent folder](../README.md). The driver
checks [three SHA-256 hashes](hashes) before running AnTT.

## Inputs and results

Each of `a`, `b` and `c` is an Int64 bit pattern from 0 through
2^64 − 1. Let M = 2^63. Pattern M represents the signed minimum.
[Tag.antt](src/Tag.antt) proves `old_gcd` and `old_lcm`. For each
operation, write r for the mathematical result on the magnitudes of
b and c. Write n for the result on the magnitude of a and r.

* If r ≥ M the first call throws an uncaught `OverflowError`.
* If r < M the second call returns n when n < M and throws an uncaught
  `OverflowError` otherwise.

Each theorem supplies a finite number of quiet steps to that ending.
The first case matters when n would still fit.

[Classification.antt](src/Classification.antt) proves `rc2`. It
identifies every triple that throws despite a representable result.

* For gcd, a lies outside {0, M} and (b, c) is (0, M), (M, 0) or (M, M).
* For lcm, a is 0 and the lcm of the magnitudes of b and c is at least M.

All other triples return the mathematical answer if it fits and throw
otherwise. The proof uses associativity to compare the right gcd fold
with the repaired left fold.

## Machine proof

Both public methods make two binary calls. The first goes through
`_apply_iterate` at statement four. The second uses the returned
value at statement five. The same proof of composition covers both
operations. Its premises on the instruction sequences are checked
by reduction for each of the two exported methods.

[Gcd.antt](src/Gcd.antt) handles the binary gcd in its actual caller.
The zero cases reduce to checked absolute value. For nonzero inputs,
only two signed minima together can overflow. [build.sh](build.sh)
adapts the generated paths and arithmetic from RFC 02's
`unknown-inputs`. It binds the path proofs to this image's function
and method numbers, slot order, loop position and step counts. It
uses [the binary lcm proof](../fold/src/Pair.antt) with the old gcd
call. The kernel checks all these changes against the fresh image.

## Code and scope

The driver reads `base/intfuncs.jl` from rc2 commit
`ca0c5c992f978e223b91217c95ee1c758f5b1eba`. Lines 161–162 are the
two public folds. Lines 53–64, 68–95 and 136–144 supply the binary
methods and their helpers. The [exporter](../fold/inspect.jl) loads
them into a separate module on Julia build
`f749cbccfe3913bcc24a7c57be4dc5479af019fb`. It checks the source of
the gcd overflow helper in Base against rc2. The driver also compares
`base/intfuncs.jl` at the commit reported by the running Julia with
that pinned build. Here it discovers methods
on calls to the old folds alone, so the module numbers and hashes
differ from those in the combined export.

The two `.stmt` hashes cover the ordered lowered statements printed
by `Export.whole`. The image hash also covers dispatch data, callees
and the initial heap. Source extraction and the Julia build are
trusted. The result concerns these methods in the exported image.
It does not cover a separate rc2 runtime, other types or arities,
native code or exception messages.
