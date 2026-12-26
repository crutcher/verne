# Heap checks

Run these assertions from the repository root.

```sh
nice -n 19 bazel run //docs/frontier/rfc02/all-by-script/heap:heap_check
```

The fixture has one image object and no maker. The checks call the
[generated verbs](../work/src/lib.rt) on this state and on the states
they return. They cover a missing object, a gap, an out-of-range cell,
allocation, address lookup including the one-past address, and starting
one task twice. A small depth bound and a byte count that overflows the
rounded size exercise refusals. Retained copies let the checks reread
the original cells after each update.

The worker contracts cover agreement with the definition on success.
The assertions check these particular inputs and coverage expectations
at runtime. This is a synthetic state with no threads or methods.
