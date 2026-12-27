# The definition can write the replacement

**Nine of ten.** *Proved.* For these calls, the generated scalar
Julia agrees with the definition for **all Int64 contents**, including
ties and unsorted inputs. Length, storage layout and scalar arguments
stay fixed. The unit is one call.

*Ran.* The [rule fixed before inspection](./round3/DRAW.md)
screened 427 documentation programs the definition got right and
the binary refused. From 50 eligible vector literal calls, hash order
picked [ten names in ten programs](./round3/lot.tsv). The binary
refused all ten calls separately and printed the expected answers for
the nine replacements at the sampled inputs.

| Program | Method | Free words | Leaves |
|---|---|---:|---:|
| D0012 | length | 4 | 1 |
| D0512 | iszero | 3 | 4 |
| D0617 | minimum | 3 | 4 |
| D0623 | findmin | 4 | 8 |
| D0625 | argmax | 4 | 8 |
| D0750 | searchsorted, key 0 | 6 | 54 |
| D0751 | searchsortedfirst, key 5 | 6 | 7 |
| D0752 | searchsortedlast, key 9 | 6 | 7 |
| D0753 | insorted, key 9 | 6 | 54 |

## Read each decision just before use

*Ran.* The normal form of three-word minimum exceeded a megabyte.
I ran a concrete call alongside free words. At each comparison I
followed its choice and queued the other arm. Reading types, results
and final cells produced this entire D0617 client.

```julia
flags = (b < a, c < a, c < b,)
keptD0617(a, b, c, flags) = (flags[1] ? (flags[3] ? c : b) : (flags[2] ? c : a))
keptD0617(a, b, c, flags)
```

*Proved.* [Layout](./round3/Layout.antt) follows each argument
to its backing store. Each generated `definition` starts at dispatch
and checks the return, silence for any host and every old heap object.
Its `target` parses and runs the file with those words bound in the
prelude. It checks success, silence, unchanged foreign state and every
final input global. Both reduce to projections of the same `shared` tree.

*Proved* separately in `Control`. No mutator made the draw. For
`reverse!([1:10;],1,4)` from rc1 `test/arrayops.jl:1809`, four globals
are written. All ten final words and the return tag for the original
array agree for every input.

## The one miss

*Ran.* Only D0083, `issetequal([a,b],[c,d])`, needs two vectors.
I supplied both by hand. The reader met a hash-dependent address.

*Proved.* [The sample](./round3/SetSample.antt) returns true.
The [bounds check](./round3/Bounds.antt) at move 3383 always
passes. **Split earlier on the integer.** [Place.lookup](./round3/Place.antt)
checks all 16 offsets at move 3024. After 3396 moves, the next read
selects a byte by the low four hash bits of `c`. Its current value is
always zero. Later insertions and lookups remain open.

*Ran.* A blind helper found a limit. [Spare capacity](./round3/capacity.jl)
changes a return from 1 to 2 despite identical initial and final words.

*Guess.* Start translating whole callers with private temporaries
alongside the forty primitive proofs. Track writes by slot and prove
which subsequent reads see them.

*Read.* [Scope and prior work](./round3/README.md). The binary
(`fd2e374bf`), export and type staging lie outside the proof against
evaluator spec `512cc8b03`.

*Ran.* All 18 checks passed with `FRESH=1`, zero rejections and zero
holes. The clean `insorted` retry took 100 seconds. Set `PROBE=1` to include
the two normal-form diagnostics.

```sh
nice -n 19 taskset -c 0 bash docs/frontier/rfc02/round-1227/verne-and-definition/round3/check.sh
```
