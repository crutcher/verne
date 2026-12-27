# Read the tests, then prove both arms

**Eight of ten so far.** *Proved.* A translator read Julia’s decisions
from the definition and generated scalar Julia. The evaluator spec
agrees for **every assignment of Int64 words to the input cells**.
Lengths, scalar arguments and storage layout stay as sampled.

*Ran.* The yardstick’s archived `verne-head` refused all ten original
calls in isolation. It accepted these eight translations and printed
the reference answers. The mutation control is extra.

| Program | Method | Free cells |
|---|---|---:|
| D0012 | length | 4 |
| D0512 | iszero | 3 |
| D0617 | minimum | 3 |
| D0623 | findmin | 4 |
| D0625 | argmax | 4 |
| D0751 | searchsortedfirst, key 5 | 6 |
| D0752 | searchsortedlast, key 9 | 6 |
| D0753 | insorted, key 9 | 6 |

*Proved* by `definition` and `target` in each generated ID module.
Both use `shared`, a single decision tree with paired answers. One side
starts at dispatch on an exported Base image. It checks the return,
silence for any host, and the final contents of every old heap object.
The other starts with the words bound in the prelude, parses and
executes the comparisons, then installs and calls the selector in
the resulting process. It checks success, empty output and unchanged
foreign state. These are scalar replacements for individual calls.
The proof stops before reinserting them into a caller.

*Read.* [Draw and failure criteria](./round3/DRAW.md), [lot](./round3/lot.tsv).
This is a stress test of literal vector calls. The yardstick’s
`main-pace/README.md:2–4` identifies the binary as `fd2e374bf`.
The [proof setup](./round3/README.md) uses the later evaluator
spec `512cc8b03`. Export, type staging and the binary are outside the proof.

## What surprised me

*Ran.* Normalizing minimum on three unknown words exceeded a megabyte.
Reading each Boolean just before use gave two small comparisons
on the sampled path. A second run can take the opposite arm. The
proof checks all four paths against the original machine.

*Proved* in Control. No mutator made the draw. In Julia rc1’s
`test/arrayops.jl:1809`, `reverse!([1:10;],1,4)` changes the first
four cells. The translation returns their new order, the six untouched
words and a tag meaning the original array. All ten words are free.

*Ran.* A blind helper found a limit. Two vectors starting at `[1]`
and ending at `[2]` returned 1 and 2. Spare capacity decided whether
a reshape kept seeing the write. See [capacity.jl](./round3/capacity.jl).

## What remains

*Ran.* The final search tree for D0750 is still under test.
For D0083, `issetequal`, changing one key moved the first dictionary
lookup from bucket 2 to 1. A Boolean answer cannot supply an address.

*Guess.* Next expose symbolic reads as well as comparisons. Start
with the small dictionary, including colliding keys and a missing key.

*Ran.* Repeat from the root with the local tools.

```sh
nice -n 19 taskset -c 0 bash docs/frontier/rfc02/round-1227/verne-and-definition/round3/check.sh
```
