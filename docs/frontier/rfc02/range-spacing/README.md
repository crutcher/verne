# When rounding cannot make two neighbors equal

[Spacing](src/Spacing.antt) works in integer units after scaling all
quantities by a common factor. Each endpoint can move inward by at
most 32 units of error. If the high step exceeds 128 units and the
opposing low step is at most half the high one, the exact gap exceeds
64 units. It stays positive after both errors. Equality at the threshold
would leave room for a tie. The file also adds six stage bounds and
gives a separate bound for linear interpolation.

[The check](cases.jl) takes 64 neighboring pairs at each combination
of three origins and sixteen positive integer steps. The exact points
are integers. Converting observed outputs to integers is exact on
these inputs. One unit is 1/32 and the low step is zero. The check
bounds each observed error by one whole number, then tests the strict
guard. All 2,304 admitted pairs increase. There are 32 ties outside it.

The proof assumes the error bounds. The examples check them at these
positions only. Neither establishes the bounds for arbitrary ranges.

From the repository root use Bun and set JULIA_RC2 to the absolute
path of Julia 1.14.0-rc2 on x86-64 Linux.
Set RATTLE and ANTT to the Rattle checkout and checker by absolute path.

```sh
nice -n 19 bun docs/frontier/rfc02/range-spacing/check.ts
```
