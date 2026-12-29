# Big integers at the foreign call boundary

From RFC 02, with Julia 1.14.0-rc1 and the [evaluator](../../../../evaluator/README.md),
run each script in a fresh process.

```sh
INDEX_ALIASES=1 UNTIL_UNWRITTEN=1 NATIVE_IDS=1 bun evaluator/count.ts programs definition/tools/programs/big-integers --cores 1
```

| Script | Expectation |
|---|---|
| Parse | Eleven true lines. Julia checks the prefix and embedded NUL before handing a pointer and a base to GMP. Case starts to matter at base 37. |
| Destination | Six true lines. At the raw call the first NUL ends input. The return code and the old integer both matter on failure. |
| Division | Sixty true lines. Test exact and inexact division with either sign and overwrite the divisor with the floor quotient. |
| Choose | Thirty-one true lines. Use the top argument as the destination, including negative tops, then compare a result wider than a machine word with its decimal expansion. |
| Limit | Julia prints true. The definition stops at the 251st coefficient, even though the result would fit. |

These tests check values and visible writes. They make no prediction
about how many spare limbs a call allocates.
