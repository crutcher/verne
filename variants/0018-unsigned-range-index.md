# Case 0018. An unsigned index can't reach a range's negative element

Issue #4451 records this error in Julia 1.14.0-rc2 (#4450).

```julia
(-5:5)[UInt(1)]
```

Julia throws a `BoundsError`. With `UInt32(1)` or `1` for the index it gives -5,
and `(-5:5)[UInt(6)]` gives 0.

## Why it qualifies

The index is in bounds: position 1 of a range with eleven elements. Julia's
`getindex` of a `UnitRange` adds the start and `i - 1` in the promoted type,
which is `UInt64` or `UInt128` for these indices. A negative sum wraps to a large
number there, and the test against the range's last element fails. The same
position with any other integer type gives the element.

## What Verne does

Add in the integers, then test the sum against the range's ends. So from 1 to
the number of elements, the answer is `first + i - 1` for every integer type of
the index (`element-at` in `crates/verne/eval/lemmas/Ranges.antt`). An index past the
end, 0 and a negative one throw as before, with the index as given.

Compare `tests/conformance/run/range_unsigned_index.jl` with rc2. Retire the
difference when Julia gives the element.
