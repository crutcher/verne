# A blind draw that didn't take place

The rule was written down before the search ran, and before any script was tried on such loops. The last part came after it.

**What was to be drawn:** loops of `Base` that fill a new vector, counted by the method that holds the loop: its name, file and line. Each method gets one chance, whatever the
element type, the function that it calls, or the call that leads to it. The scripts would have been developed on `Vector{Int64}` only, and the test would have been the same or another method on
`Vector{Int32}` and `Vector{UInt8}`. So a hit would have shown that a proof carries over to another element type, and not that a new loop is understood.

**What qualifies:** the calls are those of [calls.jl](../../learned-loops/calls.jl), each on increasing, equal, falling and repeating small numbers at the lengths 5 and 11, with at most 60,000
moves of the exporter's interpreter. Calls that need valid indices or a permutation get the increasing ones only. A loop counts

- if it jumps back at least twice in one activation, and not equally often at the two lengths;
- if it stores single words, at both lengths, into the storage of the result;
- if the result is a new vector with a storage of its own, and the arguments are as before.

**What then:** if at least twenty methods qualify, order them, shuffle them with `Xoshiro(20270109)`, and take the first twenty. If there are fewer, publish only this count, and fill
the list up with nothing else: no other names for one method, and no loops that only read.

## What happened

**18 methods qualified, so nothing was drawn, and no score exists.** Of 8,918 runs, 1,242 gave a new vector. All 17 methods found with `UInt8` were also found with `Int32`. While it was decided, only the counts were looked at, not the names.
After the first count the search was widened once, before any name was looked at: a view into an array now counts as a new vector if the array is new. That added 14 routes, and no method.

`run.sh` makes the search again and compares the counts with [summary.txt](summary.txt).

The search only watches. It doesn't see copies of a whole storage, and its list of calls isn't all of `Base`.
