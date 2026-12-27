# Twenty more methods of `Base`, drawn blind

**Of 20 methods that a lot chose, 4 got a theorem for all inputs from our scripts, and nobody wrote a line for any of them:** `iscntrl(Char)`, `first(Vector{Int64})`,
`ncodeunits(Char)` and `minmax(UInt64, Int64)`. [The draw before](../next-method) gave 1 of 20. This is the first number that says something about the next method: the scripts were
finished before the lot was drawn. One lot of twenty is little, so read 4 of 20 as "between one and nine in twenty". None of the four has a loop.

| | Blind | After repairs made with that lot in view |
|---|--:|--:|
| [The draw before](../next-method/lot.txt) | 1 of 20 | 4 of 20, and 5 of 20 with the repairs below (`unique!` is new; [table](old.tsv)) |
| **[This draw](lot.txt)** | **4 of 20** ([table](results.tsv)) | none made |

## The two repairs that came before the draw

Both follow from what stopped the earlier twenty, and neither knows a method's name.

* **Code on paths that no sample call took.** An image held only the methods that its samples ran, so an untaken error path ended in a `MethodError` that Julia doesn't raise. With
  `EXPORT_PATHS=1` the exporter also follows the calls that Julia's inference sees on every branch, [within stated bounds](../../definition/tools/README.md#calls-outside-a-trace). And a
  `MethodError` only counts if rc1 gave the same refusal while the image was made; otherwise the script stops and names the missing method.
* **Floating point** stays as "this operation on these operands" while the script searches ([FloatTerms](../src/FloatTerms.antt)). AnTT still replays every move with the definition's own arithmetic.

## What stops the other sixteen

The first obstacle of each. Behind it there may be another.

| Calls, with their rank in the draw | Count | What stops it, and what to try |
|---|---:|---|
| 1 `cld`, 2 `mod`, 6 `digits!`, 14 `fld`, 24 `fldmod1` | 5 | AnTT gives up after 50 million steps, even with one test at a time: split the work inside a test |
| 9 `foldr`, 10 `acoth` | 2 | an `ArgumentError` or `DomainError` that holds a string |
| 13 `sin`, 25 `acscd` | 2 | a tuple or a memory reference in a new object, where the script expects an `Int64` |
| 18 `atand`, 22 `cbrt` | 2 | too many paths: treat a call that comes again as one step |
| 8 `gcdx` | 1 | the symbol in an `InexactError` |
| 11 `allequal` | 1 | a `Bool` carried around a loop |
| 15 `searchsortedfirst` | 1 | every path is proved; a bound on the number of rounds is missing |
| 19 `kron` | 1 | the image lacks a name, `Core.OpaqueClosure` |
| 21 `argmin` | 1 | a new object next to a vector of the caller |

## What the theorems say, and what they trust

For every input, every caller and any heap: the call ends after a stated number of moves with the stated result. `first` wants a vector [laid out as usual](../src/Arrays.antt), and on an
empty one the theorem goes up to the `BoundsError`, not to its handler. The theorems are about an image that Julia 1.14.0-rc1 and an unproved exporter made. An image can still lack a more
specific method than the one it has, and then the theorem is about the wrong method. Nothing here says that Julia itself does the same.

## Repeat it

With Bun, GNU timeout, Julia 1.14.0-rc1, AnTT and Rattle's checkout; `JULIA`, `ANTT` and `RATTLE` name other places. From here:

```sh
export EVAL_WORK=$(mktemp -d)
bash draw.sh | diff lot.txt -     # with Julia as `julia` on the PATH or in JULIA: the same twenty
nice -n 19 bun count.ts           # ten minutes; --old for the earlier twenty
nice -n 19 bash check.sh          # two examples: a throw that no probe took, and floating point
```

A method has 600 seconds from its export to its proof. The proofs aren't kept: `count.ts` writes and checks them anew, and prints where. "Float cuts" in the tables counts
floating-point operations met on the way.

**The order,** by the times of the commits and the first file of the run, 2026-12-27, UTC: scripts finished 04:18:21, the draw 04:18:29, the list committed 04:18:37, the only run started 04:18:41. The seed, 20261228,
is the one after the last draw's. Of 237 methods in the lot the first 25 gave twenty new names; the other five had been in one of the earlier lots.
