# Which loops were held out

The rule was written down before the search ran, except for the two changes at the end. The split was committed before a script was developed on it, and the scripts were frozen before they saw a held-out loop.

**What counts as one loop body:** the method of `Base` that holds the loop, by its name, file and line. All calls that lead to it count once, whatever their types.

**The search:** [calls.jl](calls.jl) lists 451 calls, also calls that write into their arguments, that take two vectors, or that take a function. Each runs on known vectors of the lengths 5, 11, 19 and 35: increasing, equal, falling, repeating and mixed small numbers.
Calls that need valid indices or a permutation get the increasing ones only. A method qualifies

- if it jumps back at least twice in one activation, and not equally often at all lengths;
- if a word of the caller's vectors is read or written between a turn and the next, by the loop or by what it calls.

Nothing is asked about the order of the reads, about other loops in the call, about the kind of answer, or whether a proof looks possible.

**The split:** the ten loop bodies of [the earlier draws](../arrays/README.md#three-loop-bodies-that-are-left), and those of `fill!`, `_mapreduce_dim` and `mapreduce_impl`, had been studied before, so they can only be trained on. The others are ordered, and shuffled with `Xoshiro(20270108)`.
Half of all bodies, rounded up, are held out. For each body one call stands: the one that comes to the fewest other bodies. If the call for another body also runs through a held-out one, it goes to a third list, `shared`, and isn't used for training either.

**What counts as a hit:** a script writes the proof for that one call, for every length and all words, with how the call ends and the heap; AnTT accepts it; and at least 20 comparisons with Julia agree. No line by hand for a method, no repairs after the scripts have seen the list, no second draw. Each refusal is listed.

**Two changes before the split was made:** the search first ran out of time as one process, so it was cut into parts, and two shapes of arguments were dropped. And a loop has to jump back twice in one activation, not only in one call.

## What came out

8,860 runs, of which 2,049 failed or were stopped, gave 61 loop bodies: 27 to train on ([train.tsv](train.tsv)), 3 shared ([shared.tsv](shared.tsv)), and 31 held out ([held-out.tsv](held-out.tsv)).

**These aren't all loops of `Base`.** The list of calls was written by hand, and what it doesn't reach isn't counted.
