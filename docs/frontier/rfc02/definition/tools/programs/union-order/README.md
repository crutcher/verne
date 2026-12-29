# Union order when applying a type

Run these programs separately from the RFC 02 folder with the
[evaluator](../../../../evaluator/README.md) and Julia 1.14.0-rc1.

```sh
bun evaluator/count.ts programs definition/tools/programs/union-order --cores 1
```

Every output line should read `true`. The comparison checks the
output and how the script ended. An early stop leaves a case open.

| Script | What to check |
|---|---|
| U01 | A property call can find the recorded type after applying one parameter. |
| U02 | Substituting Int in a union puts it ahead of String. |
| U03 | The same reordering happens in the upper bound of a later parameter. |
| U04 | Any covers the remaining member. Its binder disappears, even if another argument was supplied. |
| U05 | A tuple of zero elements no longer needs its element variable. A tuple of two still does. |
| U06 | Integer covers the new member Int. |
| U07 | Changing one bound can eliminate a member in the next bound. |
| U08 | A closed index bound keeps its old first member. A new union of the same arms starts with Int128. |

U08 follows the shape of rc1's StridedArray. Its last member is a
SubArray. Under the array binder, the index binder has a tuple bound
whose Vararg contains the union. The first member of that union
differs from the first member of a new union built from its two arms.
