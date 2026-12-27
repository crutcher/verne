# Draw fixed before execution

Use installed 1.14.0-rc1 on x86-64. Source references below are under
share/julia/test. Read the corrected yardstick only. This is a directed
search after reading the sources. Neither random sampling nor an estimate
of the fraction of Julia that is right. No prior-round case earns credit.

## Unit and verdict

One source row with one changed representation, one edited whole program,
or one ordered byte pair with one law is one trial. Exclude unchanged
controls and diagnostic observations. Require the original to pass. A
false transported assertion, changed output or new exception is a raw
difference. A failed setup or a bad source selection is a harness error.
Report and repair it before counting, keeping the same draw.

A find needs a small standalone public call, a specific promise covering
it and a repeat on rc2. A documented equation with no possible answer counts
as a specification bug. Separate that from a fixable implementation failure.
Merge rows explained by the same failing requirement at the same boundary.
A difference licensed by the manual is allowed. Give the sentence and check
the weaker relation. Leave the rest open, including test-helper-only failures
without evidence against Base. Recheck each witness on 1.10.11 and 1.13.5.
Time one sequential cold process per family including startup and JIT.
Report elapsed and CPU time separately from diagnosis and version checks.

## A. Transport selected assertions

Take self-contained positive assertions with a single replaceable argument.
Select by hand before the run. Read each assertion from the installed source.
Check the element sequence, and the axes for unshifted vectors. Observe
values, not storage identity. Use fresh inputs. No mutation.

* Vectors from arrayops.jl lines 14, 668, 670, 671, 681, 689, 690, 735,
  736, 1801, 3033 and sorting.jl lines 40 (first equality), 49, 79.
  Try views indexed by Int, Int32, UInt and Int128 unit ranges (subarray.jl
  601–605), ImmutableArray, OffsetArray with shift 0 and shift -3
  (testhelpers, offsetarray.jl 17–21). Shift findprev starts too. Record
  raw equality first. For shifted keys, translate the result back, including
  sortperm entries. For returned arrays compare shifted axes and values.
* Strings from strings/basic.jl lines 82, 86, 92, 96, 481 (T = String),
  727 and strings/util.jl lines 22, 23, 139, 143, 202, 228, 322, 329.
  Try SubString, Test.GenericString, Base.AnnotatedString without annotations
  and StringView on Vector, ImmutableArray and codeunits. See strings/types.jl
  285, strings/annotated.jl 157, strings/stringview.jl 4–8.
* Backings of StringView for the bytes of "ab" in strings/stringview.jl
  48 and 615–618. Ask for Symbol(s) and the one(s) == "" part separately.
  Try codeunits, UnitRange, a view, ImmutableArray and unshifted OffsetArray.
  A returned empty value must also be a left and right identity.

I expect some shifted indices and a missing zero-argument constructor
inside one. If all differences are justified or helper defects, this
kind of join adds no new bug. The adversarial reader's empty ranges with
different first values are why equal elements alone never decide a find.

## B. Change who becomes a neighbour

Cross the singleton alphabet of strings/basic.jl 633–636 with itself.
All 256 × 256 ordered pairs (a,b), ordinary String only. Three trials each.

1. Reverse the string of a,b. Check the reverseind equation from
   strings/types.jl 285–292 at every index of the result. The malformed
   pair in strings/stringview.jl 237 suggested this. Record whether any
   original index could supply each missing character.
2. In a,'x',b retain the invalid characters with filter(!isvalid, s).
   Compare its characters with filtering collect(s). Join the filter
   examples at strings/basic.jl 273–279 with character validity at 711–719.
   Also check whether a second filter changes the result.
3. Negative control. Compare the length of concatenated singletons with
   the sum of their lengths. Check that the bytes survived.

I predict 64 × 56 differences in each row. A continuation 80–bf can attach
to c0–f7. Reverse needs them in the opposite order. Of the filter cases,
64 × 30 should even produce a valid character that the predicate rejects.
A counterexample outside those rectangles kills this explanation. If the
two operations preserve character sequences or their contracts exclude
invalid data, there is no new law failure here. The concatenation warning
alone cannot earn a find.

## C. Independent source edits

Take nine reviewed successful scripts with defaults, locals or dispatch
from corrected/in. Use line numbers in the originals. Rename just the
indicated local binding and its uses to a fresh name. Swap independent
adjacent definitions (including distinct signatures). Add an uncalled
method f(::Val{:...}) with a fresh tag. Put one top-level print expression
inside a fresh zero-argument function and call it once there.

| Script | Rename | Swap | Wrap |
|---|---|---|---|
| C065 | a 3 | — | 4 |
| C066 | t 8–9 | — | 11 |
| C067 | x 5 | 7–8 | 6 |
| C069 | x 3 | 3–4 | 6 |
| C074 | x 10 | 3–4 | 11 |
| C077 | ys 3 | 9–10 | 5 |
| C078 | z 20–21 | 27–28 | 4 |
| C099 | h 8–9 | 13–14 | 11 |
| C189 | x 6 | 3–4 | 7 |

Every nonempty subset of available edits, 7 × 15 + 2 × 7 trials.
Run in separate modules. Check normal completion and exact stdout against
both archived rc1 records. No time, diagnostics or source coordinates in
the oracle. I expect zero. Any change with an agreeing unedited baseline
defeats that prediction. Recheck binding, method reachability and fresh
process isolation before calling it a bug.
