# What would make this fail?

These are retrospective examples, chosen with the source open. A helper has already
found individual witnesses for mixed signs and three arguments of lcm, and
prevpow near a word limit. The question is whether a rule gets there.

1. Fit each position of binary gcd and lcm independently from the same-type
   tests in the first test set of rc1 test/intfuncs.jl. At fixed inputs 0 and 1,
   try a constant, copy, absolute value and checked absolute value. Require two
   distinct inputs. Include the throws. Expect a unique rule for each position.
   If several survive, report the tie. If any seed fails on replay, stop counting.
2. Use the existing signed 64-bit image. Expect an AnTT check of the fitted
   binary laws, including the exceptional case. If the proof needs a premise
   stronger than a word bound, leave the rule open.
3. Use a constant law on both sides to insert one argument into each throwing
   test, in all three positions. Expect the front alone to fail. Try every
   ordered 8-bit pair and compare the failures to an independent exact model.
   Any disagreement kills the proposed condition. Try changing just the
   type of the zero or one as a separate test of the same law.
4. Separately, extend the power comparison at lines 402–409 to machine
   endpoints. Expect a wrong prevpow with a representable answer. Require
   an exact bracket between consecutive powers, independent of Julia logs.
   A disagreement only when the answer does not fit would be inconclusive.

## After the grid

The frozen arithmetic image has signatures but no bodies for the two
vararg methods. Export the first Int64 throwing pair per operation that
contains 0 or 1, with the constant first and last. Expect to check both
the exception class and the contrasting return by reduction. An absent
body, unsupported splat or timeout leaves this as Julia evidence only.

## Power experiment

Fit lower and upper powers (strict and inclusive) to the positive
integer comparisons in the power test set. Success means one rule per
operation. Use exact multiplication in Bun. Extend the loop's bases
2 through 5 to 16, with x at each signed and unsigned maximum. Keep
out-of-range answers separate. Compare each with BigInt Julia too.
For UInt128 also try the first 4097 bases starting at 2^64. The rounded
square can wrap to a positive number, so positivity alone may miss this.
If every wrong answer is nonpositive this last suspicion fails.

## Remove the choice of 0 and 1

As a sensitivity check use every observed Int64 value in each argument
position, with at least two distinct other inputs and one success.
No new right sides. Expect spurious constant fits, for instance from
arguments of opposite sign. Try 0, 1, -1 and both signed limits against
each unique fit before proof. If unsupported fits survive, keep them
open. If none of the extra fits fail, this small search adds no value.
This measures coverage within two selected functions, not a blind draw.

## What the square loses

At 2^64 + 1 the wrapped square is greater than the base and below
the UInt128 maximum. Expect the same for every positive increment
through 2^62, and overflow in the next multiply. Check the integer
part against the two primitive rows. A missing inequality leaves the
explanation open. No assumption about a log estimate can come from
this proof.

## Final replay

Regenerate the three-argument image and declarations in a fresh project. Expect
the same declarations with the cache disabled on each check. A
timeout means the uncached verdict remains open. Compare the reading
copies with the generated files byte for byte.
