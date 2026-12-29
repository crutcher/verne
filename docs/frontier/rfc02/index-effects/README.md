# Reading one slot and writing another with a single update

In [this update](cases.jl), `indices` always names the same generator.
Its one element comes from a mutable cell. Start with the cell set to 1
and an array containing 8, 4 and 6.

```julia
a[indices...] += (location[] = 2; 3)
```

Julia 1.14.0-rc2 reads 8 at position 1. The right side changes the cell.
Another traversal gives position 2, which receives 11. Saving
`args = (indices...,)` before the update instead puts 11 at position 1.
The log measures traversal of the generator. Its construction happens once.

Across 27 pairs the visit logs always differ. The arrays differ in 18.
A [second grid](grid.jl) varies four iterable forms, two prefixes, three
suffixes, three right sides and three update forms. The comparison
evaluates the suffix before saving the expanded indices. In 124 pairs the
returned observations differ, including the log and mutable index.
Nine pairs differ through exceptions. With `@views` applied to the update,
80 returned observations differ, six comparisons involve runtime
exceptions and 72 definitions fail before the call. The comparison uses exception
types and ignores messages. A separate tuple assignment serves as a
control for a splat next to a mutation.

This distinguishes two lowering choices. It leaves open which one the
language should promise.

From the repository root use Bun and set JULIA_RC2 to the absolute
path of Julia 1.14.0-rc2 on x86-64 Linux.

```sh
nice -n 19 bun docs/frontier/rfc02/index-effects/check.ts
```
