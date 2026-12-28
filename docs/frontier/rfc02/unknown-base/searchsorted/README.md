# Binary search on a vector that isn't sorted

**What was found:** `searchsortedfirst(A, x)` treats every `Vector{Int64}` as a sorted one. **For each vector there is exactly one sorted vector of the same length that gives the same answer for every `x`.**

For `[5, 1, 6]` it's `[1, 1, 6]`. A search for 2 answers 3 on both. If `[5, 1, 6]` is sorted, to `[1, 5, 6]`, the answer is 2.

**How it's made,** without knowing `x`: take the word in the middle, where Julia looks first. Cut every word to its left down to it, and raise every word to its right to it. Do the same in each half.

What else is proved, for every vector with less than 2^63 words, sorted or not, and every `Int64` `x`. `j` is the answer.

- **The run ends, and the heap is as before** (`Search.exact`). The answer is what the halving gives, written as a small function.
- **`1 ≤ j ≤ n + 1`, and the two words beside the cut are right:** `A[j-1] < x` if `j > 1`, and `A[j] ≥ x` if `j ≤ n` (`Boundary.arbitrary`). On an unsorted vector `j` needn't be the first such place.
- **A larger `x` never has a smaller answer** (`Monotone.monotone`).
- **All words before `j` are below `x` and all others aren't, exactly if** no word below `x` stands after one that isn't (`Boundary.necessary`, `sufficient`). That holds for every `x` exactly if the vector is sorted (`ordered`, `Monotone.converse`).

The sorted vector is `Proxy.proxy`. `sorted` says that it's sorted, `agrees` that both searches return the same value for every `x`, and `uniqueSorted` that every other sorted vector with these answers has the same words.
Only the value is compared there: the two runs can take different numbers of moves, and each has its own vector in its heap.

## What the theorems don't say

- **They are about this version of a method.** Julia asks for a sorted vector and promises nothing for others. So these are facts about Julia 1.14.0-rc1, and another version may do something else.
- Only the default order, `Int64` words, and a fresh vector without spare room. `searchsortedlast` and `searchsorted` aren't covered. One sorted vector for both searches exists for every vector only at lengths 0, 1, 3, 7 and so on ([collection-laws](../../collection-laws)).
- **They are about the definition, not about Julia.** What you have to trust: AnTT; that the definition does what Julia does; and that the exported world holds what Julia has. The comparison tests the last two on samples.
- `n + 1` is given as an `Int64`. For a vector of 2^63 − 1 words that would be −2^63. No machine has such a vector.

**Compared with Julia 1.14.0-rc1:** 49,247 searches follow these laws: all vectors with up to 8 words from −1, 0 and 1, and a few with the least and greatest `Int64`. 29 equations, which AnTT checks, compare the theorems with Julia's answers, and `proxy` with a vector made in another way.
**Tried, to see it refused** (`--mistakes`): a right half with one word too many; the place before the answer; an `x` that may never equal the word at the answer; and words that aren't cut down.

## Run it

On x86-64 Linux with [the toolchain](../../../../TOOLCHAIN.md) and `bun`; no Bazel and no download. `RATTLE`, `ANTT` and `JULIA` are set as for [arrays](../arrays/README.md#run-it).

```sh
docs/frontier/rfc02/unknown-base/searchsorted/run.sh --mistakes
```

It takes about a minute, and checks 1,220 declarations with an empty cache, the definition included. `--keep` leaves the folder there, and `--warm` uses AnTT's cache.

| File | What it has |
|---|---|
| [Proxy.antt](Proxy.antt) | the sorted vector, and that there is only one |
| [Boundary.antt](Boundary.antt), [Monotone.antt](Monotone.antt) | what the answer says about the vector, and how it grows with `x` |
| [Search.antt](Search.antt), [Lap.antt](Lap.antt), [Entry.antt](Entry.antt) | the answer at every length, one turn of the loop, and the start |
| [image.jl](image.jl), [trials.jl](trials.jl) | the exported world, and the comparison with Julia |

The laws for the unknown vector and for pieces of runs are those of [arrays](../arrays), and the read of a word that of [new-arrays](../new-arrays/Read.antt).
