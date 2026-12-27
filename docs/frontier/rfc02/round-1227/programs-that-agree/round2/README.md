# Crossing Julia's view and string tests

Run from the repository root on this Linux machine. The command pins Bun
and both children to one CPU. Adjust the CPU number on another machine.

```sh
nice -n 19 taskset -c 6 bun docs/frontier/rfc02/round-1227/programs-that-agree/round2/cross.ts
```

The script uses the local Julia 1.14.0-rc1 and rc2 releases in
`/opt`, one at a time. It needs their bundled tests.
Each process receives a small Julia program on standard input.
It changes no installed files or methods. The script checks a digest of
the selected test lines before using any of their text. Review the line
numbers, substitutions and assertions again for a new test release.

## Read the output

1. The first screen looks for possible competing methods. It visits defined,
   nondeprecated Base names other than names starting with `#`. It takes each
   function or type once, skips builtins and groups its Base methods by file
   and line. A group with at least three argument counts is a candidate.
   Between the shortest and longest methods, each intersection with a
   different visible method of the same function gets a directed entry.
   Sharing a source location need not mean default syntax. An intersection
   alone says nothing about which arguments reach it.
2. The replay takes individual equalities and loop inputs from the string
   tests listed in `program`. The choices of assertions and where to vary
   their input are manual. The single-byte test starts with a vector. The
   three-byte test already asks about a view. Both use the upstream Boolean
   as the expected result. A separate check uses the unsigned range from
   `test/subarray.jl`. The string count check combines two fixtures from
   `test/strings/stringview.jl`. Identity, count type and emptiness are extra
   observations. This is a replay of selected expressions, not a run of the
   whole test suite.
3. Each output string gives one result per choice of range endpoints, in
   order `Int`, `Int32`, `UInt`, `Int128`, then a diagnostic view with
   `Base.IdentityUnitRange(Base.OneTo(Int32(n)))`. The last works only for
   the selected ranges starting at 1. A dash marks the omitted case.
   A dot means the predicate held. An exclamation mark means it returned
   false. M identifies a MethodError on the non-ASCII helper with the view
   and its bounds. T identifies a TypeError expecting Int with the view's
   length as the rejected value. Other exceptions stop the program.
   The number counts inputs with that pattern. A successful command means
   the experiment completed, even if the table records exceptions.
4. The last block calls the UTF-8 helper directly. It reports the requested
   argument count and either acceptance or the count in the caught
   MethodError. Supplying both endpoints as native integers is the control.

`KILL.md` records the initial wager. The public contract checks grew out of
the challenge to that wager. They are exploratory, with no claim of random
sampling or coverage of every Julia array.
