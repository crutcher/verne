# Case 0013. A string search matches only part of a character

Issue #2854 records the bug in Julia 1.14.0-rc1 and rc2.

```julia
s = "aα"
t = "a\xce"
println(findnext(t, s, 1))
println(findprev(t, s, 2))
println(occursin(t, s))
```

Julia prints `1:2`, `1:2` and `true`. The slice `s[1:2]` contains the
whole α. It differs from the pattern, which has only its first byte.

## Why it qualifies

The docstrings of `findnext` and `findprev` promise a slice equal to the
pattern (`base/strings/search.jl:492–496,806–810`). The rule for forming
characters also covers malformed strings (`doc/src/manual/strings.md:410–421`).
In rc1, `search.jl:401,714` searches code units without checking both ends of
the hit. A match can also start inside a character, as in
`findfirst("\xb1b", "αb")`.

## What Verne does

Verne prints `nothing`, `nothing` and `false`. A byte match counts only
when the first byte and the position after the last are character boundaries.
Search continues after rejecting a partial match. A malformed character
can still match itself. The same rule applies to `findfirst` and `findlast`.

Run `tests/conformance/run/string_whole_match.jl` with both interpreters.
Its `.out` keeps Julia's answers until the bug is fixed. The eval test
`strings_searched_and_repeated` checks Verne's. The other two examples
from the issue, `replace` and `split`, remain unsupported in Verne.
