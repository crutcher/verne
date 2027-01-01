# Scripts that learn a loop, and 31 loops that they had never seen

**2 of 31.** Scripts watch a loop of `Base` on small known vectors, guess what it keeps from turn to turn, and write a proof for every length and all contents. They were developed on 27 loop bodies and frozen. Then they ran once on 31 that had been [held out by lot](DRAW.md):

| | Proved |
|---|---|
| **held out** | **2 of 31** |
| trained on | 9 of 27: seven loops that read, and two that write |
| shared: the call also runs through a held-out loop | 0 of 3 |

> **Against the definition of 1 January 2027 the held-out result is the same, 2 of 31, and of the 27 it was trained on 7 have a proof, not 9.** `findfirst(p, A)` is one of the two that
> lost it. The definition makes a new type variable in some calls since 29 December. [results.tsv](results.tsv) has the run of 28 December, so `run.sh` ends with that difference.

The two are:

| Call | Loop in `base/abstractarray.jl` | What is proved, for every length below 2^63 and all words |
|---|---|---|
| `foreach(-, A, B)` | line 3301 | it returns `nothing`, and the heap is as before |
| `isequal(A, B)` | line 3099 | it's `false` if two words at the same place differ, and `true` otherwise. The heap is as before |

`A` and `B` have the same length, and a storage each.

**Both are less new than they look.** The two loops go through a `zip`, and keep the same things from turn to turn: a pair of words and a pair of places. The training had a loop with that layout, the one of `cmp`, and `foreach` with one vector. So the scripts carry over to another method with a layout that they know.
**Nothing here shows that they understand a new layout.**

## The 29 misses

What the scripts themselves say, for each loop in [results.tsv](results.tsv):

| Misses | Why |
|---:|---|
| 18 | **writes:** the call writes into something else than one vector of the caller, or not from the front, one word at each turn |
| 9 | **places:** four calls need valid indices, and here the words are arbitrary; in two the loop isn't entered again each time that the chosen jump is taken; and three don't go forwards, the binary searches among them |
| 2 | **endings:** the answer is neither a `Bool` nor `nothing` nor a place |

Most of these are functions that make a new vector or use a second storage. [new-arrays](../new-arrays) has proofs by hand for some, among them `reverse`, `collect` and `diff`, and [searchsorted](../searchsorted) for one of the searches. They were written after this count, and don't change it.
**One of the 29 is the fault of the rule:** `keepat!(A, 1:n)` always has valid indices, but the scripts leave out `keepat!` by its name. It stays a miss.

## How it works

**A loop that reads** ([scans](scans)). A cell of the frame is compared with what was read before: a word at some place, a place, or a tuple of them. `issorted` shows why examples can't decide that alone: the cell that holds the word before also always holds the largest word so far.
Both are true, because the loop leaves at the first word that is smaller than the one before it (`Tie.maximum` in [Tie.antt](Tie.antt)). The script takes the word before, which is cheaper to prove.
Then AnTT runs one turn on unknown words, the script reads the conditions off the result, and writes a proof that goes through [Scan.antt](Scan.antt), the induction for loops that stop at the first place that passes a test.

**A loop that writes** ([stores](stores)). The script finds the word that each turn writes, and [Splice.antt](../new-arrays/Splice.antt) describes the vector in between: the first `k` words are new, and the others are as they were.

`issorted(A)` is one of the nine. It's also one of the [three loop bodies](../arrays/README.md#three-loop-bodies-that-are-left) that had no proof before. It was trained on, so that isn't a blind hit. The other two, `gcd` and `isascii`, still have none.

## What this doesn't say

- **2 of 31 isn't a share of `Base`.** The 61 loop bodies come from a list of 451 calls written by hand. For each body one call was tried.
- `A == B` on vectors compares the memory at once. The theorem about `isequal` says nothing about it.
- **The theorems are about the definition, not about Julia.** What you have to trust: AnTT; that the definition does what Julia does; and that the images hold what Julia 1.14.0-rc1 has. The 63 comparisons for each of the two hits test the last two on samples, and 58 of the 63 pairs are also those that the script learned from.
- The vectors are fresh, with `Int64` words and no spare room. An empty vector has a storage of its own here, and in Julia it shares one (crutcher/verne#3238).
- Nothing that a script writes is trusted: AnTT refuses a wrong guess.

## Run it

On x86-64 Linux with [the toolchain](../../../../TOOLCHAIN.md) and `bun`; no Bazel and no download. `RATTLE`, `ANTT` and `JULIA` are set as for [arrays](../arrays/README.md#run-it).

```sh
docs/frontier/rfc02/unknown-base/learned-loops/run.sh            # with the search and the split
docs/frontier/rfc02/unknown-base/learned-loops/run.sh --saved    # with the three lists that are kept here
```

It ends with an error if a list or a verdict differs from what is kept here. On four cores of a busy machine it took 7 minutes, with an empty cache. AnTT checks each project once more as a whole, and the one with the two hits has 1,876 declarations.

| File | What it has |
|---|---|
| [DRAW.md](DRAW.md), [draw.jl](draw.jl), [calls.jl](calls.jl) | the rule, the search with the split, and the calls |
| [train.tsv](train.tsv), [shared.tsv](shared.tsv), [held-out.tsv](held-out.tsv) | the three lists |
| [results.tsv](results.tsv) | what the scripts say about each of the 61 |
| [scans](scans), [Scan.antt](Scan.antt), [Tie.antt](Tie.antt) | loops that read |
| [stores](stores) | loops that write into the caller's vector |

The unknown vector, the runs on known vectors, and the splits come from [arrays](../arrays).

## Next

**A loop that writes into new storage** is the largest group of misses. [Fill.antt](../new-arrays/Fill.antt) has the induction, and a script would have to find the three paths of a turn. A new count then needs loops that nobody has looked at; for new vectors [18 are too few](../new-arrays/draw/DRAW.md).
