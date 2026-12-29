# Two reductions on three Int64s

Run `bash run.sh fold` from the [parent folder](../README.md). The driver
checks all five SHA-256 digests in [hashes](hashes) before running AnTT.

## Statements

[Claims.antt](src/Claims.antt) states `repaired`, `old_gcd_wrong` and
`old_lcm_wrong`. Each argument is the bit pattern of a signed Int64,
in the range 0 through 2^64 − 1. The input bounds are the only premises
of `repaired`. For all three arguments, both runs end. They give the
mathematical magnitude when it is less than 2^63. Otherwise they end
with an uncaught `OverflowError`. The ending holds after a finite quiet
prefix and stays the same for every continuation of the log.

* [Gcd.antt](src/Gcd.antt) uses the gcd of the first two magnitudes
  followed by the gcd with the third. [Unsigned.antt](src/Unsigned.antt)
  covers all UInt64 pairs. The intermediate result can be 2^63.
* [Lcm.antt](src/Lcm.antt) uses the lcm of the last two magnitudes
  followed by the lcm with the first. With a nonzero first input an
  overflowing right pair divides the positive final answer. With a zero
  first input the machine skips that pair. [Pair.antt](src/Pair.antt)
  covers the binary call from this frame, including overflow.
  [Signed.antt](src/Signed.antt) handles its nonzero gcd call.
* Both binary loops preserve gcd after restoring a common power of
  two. The sum of the two remaining arguments decreases on each turn.
  The proof keeps the actual frame and its unneeded slots across the
  back edge. The positions and move counts in the proofs are checked
  against the image each time.
* The arithmetic library comes from `docs/frontier/rfc02/unknown-inputs`.
  Its `BaseNumbers` supplies facts about `mag` and gcd.
  `BaseProducts.least_multiple_is` gives divisibility and leastness for
  positive inputs. `none_first` and `none_second` give the zero cases.
  The binary lcm path lemmas from that project receive this image's
  function numbers and are checked again.

## Code and scope

The image is from Julia `f749cbccfe3913bcc24a7c57be4dc5479af019fb`,
including the changes `90bdf7b297`, `0c6f4e804f` and `51b30eda43`.
The public three-argument methods in `base/intfuncs.jl` start at lines
189 and 222. [inspect.jl](inspect.jl) uses RFC 02's `definition/tools/export.jl`
with its version guard extended in memory and its includes resolved
relative to that file. The samples discover methods and primitives.
AnTT checks the universal claims against the resulting image on the
unchanged definition. The `.stmt` digests cover the ordered lines of
`Export.whole` for the public methods. The `BaseImage.antt` digest also
covers the callees, dispatch data and heap.

For the old code the driver reads `base/intfuncs.jl` from rc2 commit
`ca0c5c992f978e223b91217c95ee1c758f5b1eba`. It loads lines 53–64,
68–95, 136–144 and 161–162 in a separate module on the same Julia build.
The called overflow helper in Base has identical source at both commits.
[Witness.antt](src/Witness.antt) shows that for `m = typemin(Int64)`
the old `gcd(1,m,m)` and `lcm(0,m,m)` both throw. Their mathematical
results are 1 and 0. The two negative theorems exclude the specified
ending even at another step count.

The boundary is the exported RFC 02 image. Source extraction and the
Julia build are trusted. The old examples use the extracted rc2 code
in that image. There is no claim about an independently built rc2
runtime, the native compiler, exception text, mixed input types or
arities above three.
