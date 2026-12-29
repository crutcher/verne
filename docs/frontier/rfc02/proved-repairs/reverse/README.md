# Reversing the minimum signed stride

For all **2¹²⁸** pairs of Int64 endpoints `a, b`, [compare](src/Repair.antt)
checks the single public expression `reverse(a:typemin(Int64):b)`
in RFC 02. It also checks the real constructor and the isolated method
`Base._reverse(::StepRange{Int64,Int64}, ::Colon)` applied to the exact
immutable range from that constructor. The proofs use Julia’s lowered
code throughout.

Write H = 2⁶³ and take the difference d = a − b in mathematical integers.
The Julia range stores a last element, or a marker for an empty range.

| Condition | Stored range contents | rc2 reversal | Repaired reversal |
|---|---|---|---|
| d < 0 | Empty, marker a + 1 | Singleton a + 1 | Same empty range |
| 0 ≤ d < H | Singleton a | Same singleton | Same singleton |
| H ≤ d | Pair a, a − H | Empty | Throws OverflowError |

The pair needs a positive step H, larger than every positive Int64.
The proof uses unsigned words and shifts them into signed order with
`rank`. It checks exact returned fields, including the marker of each
empty result, and the exception type and reference. It does not check
the rendered error message.

[Runs.other](src/Runs.antt) covers **every other nonzero Int64 step**
on the repaired image, with arbitrary stored endpoints. The method
exchanges them and negates the stride exactly. The constructor and
rc2 comparison theorems concern the minimum step only.

## Code and replay

The repaired method is `base/range.jl:1825` at
`f749cbccfe3913bcc24a7c57be4dc5479af019fb`. The guard originated at
`6bc0048bcc19756ca3ae7da71ad3332d28cc4b9a`. For rc2
(`ca0c5c992f978e223b91217c95ee1c758f5b1eba`), [export.jl](export.jl)
loads that revision's complete one-line `_reverse` and `_isemptyrange`
methods into a separate process of the same build. The other methods
and runtime come from that build. [Calls.antt](src/Calls.antt) binds
each revision to the SHA-256 of its lowered `_reverse` method. The driver
also checks both complete exported images.

Run `bash run.sh` with absolute `JULIA_TREE`, `JULIA_BIN`, `RATTLE`,
`ANTT` and `EVAL_WORK`. It writes all generated inputs in a fresh
scratch directory and checks the proofs without the cache by default.
Set `CHECK_CACHE=` for a warm run. A concrete trace suggests Boolean
answers. [Replay](../next/src/Replay.antt) requires a proof of each
suggestion on the symbolic state. The public expression reaches its
ending within 1,100 moves. Each isolated method needs at most 800.
The exporter and correspondence with native
Julia are outside the proof.

[attack.jl](attack.jl) also checks public `reverse` in both processes
on all 65,536 endpoint pairs at the Int8 minimum step, 121 boundary
pairs at the Int64 minimum step, and 1,210 ordinary Int64 cases. The
repaired process gets three further probes with mixed integer types.

## What does Replay add?

[Select.keep](../next/src/Select.antt) tries the same nine inputs on each
image. Each endpoint comes from the minimum m, zero and maximum M.
Keep a sample only if every guide so far fails to replay it.
[Guides.filtered](src/Guides.antt) checks exactly which samples survive.
[Expression](src/Expression.antt) uses those four in its proofs for all
endpoint pairs.

| Guide | Path |
|---|---|
| (m, m) | Equal endpoints |
| (m, 0) | Empty |
| (0, m) | Pair |
| (M, 0) | Unequal endpoints giving one element |

[Guides.no_splits](src/Guides.antt) runs the existing
[Discover](../../unknown-base/src/Discover.antt) on every unordered pair
of those guides for each image. In all twelve comparisons it suggests
zero splits in 1,100 moves. The detector looks for a differing Boolean
in the entry frame. Replay can use tests inside the calls. Its arithmetic
obligations and the coverage proof are still explicit in
[Routes](src/Routes.antt) and [Repair](src/Repair.antt).

The four guides represent **exactly four histories on each image**.
As [for nextpow](../next/#did-we-find-every-history), after each of
1,100 moves we record the top frame's Boolean at the previous statement,
with its statement number, or a blank. [Repair.compare](src/Repair.antt)
carries a `Covered` witness. For every pair of endpoints it gives one
guide that matches all those observations on rc2 and on the repair.
The two images can differ. This counts histories, which omit most of
the machine state.

[Guides.split](src/Guides.antt) finds the first differing observation
for all twelve comparisons where the entry frame alone found none.
[History.different](../next/src/History.antt) rules out equal histories
whenever the reported move is positive. Each comparison below reaches
statement 2 of the named method in the first call.

| Guides compared | Method | Move in rc2 | Move in repair |
|---|---|---:|---:|
| Equal endpoints against each of the other three | `==` | 126 | 126 |
| Empty against pair or unequal singleton | `<` | 171 | 158 |
| Pair against unequal singleton | `<` | 263 | 252 |

To see the move, method name as bytes and both observations, use
`report` in place of `chosen` below.

In the generated project, run the following to see the repaired guides
in reverse order, as pairs of unsigned words.

```sh
antt nf -j 1 --process-memory 3500MiB src/Guides.antt chosen
```
