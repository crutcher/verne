# A swap can write before it throws

Swap 71 into an unassigned `Memory{Any}` slot. Julia 1.14.0-rc1
raises `UndefRefError` because it cannot return the old value.
A second header sees 71 in the slot. A replay that rolls the write
back when it catches the error loses an observable effect.
See the order of operations in [swap](../definition/src/Swaps.antt).

From the repository root with Bun and `JULIA` set to rc1, run

```sh
nice -n 19 bun docs/frontier/rfc02/swap-hole/check.ts
```

For lengths zero to three the test tries every assignment mask, pair
of positions and five checked, non-atomic operations. With length zero
the only reference is the base. A read then raises a bounds error but
the assignment query returns false. All 455 rows check four observations
against a prediction from the initial mask. The primitive reply or error,
an alias read, its assignment flag and an independent read must agree.
In 17 rows an alias sees the write at the throwing swap's target.
These are separate managed buffers. No claim covers foreign storage.
