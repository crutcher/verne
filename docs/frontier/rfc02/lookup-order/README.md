# What can a lookup index skip?

Keep the original positions in order. Even when keys repeat, a reader
that takes the first acceptable record should see the same record after
indexing. A method search also needs to retain an undecided result.

* [Lookup](src/Lookup.antt) proves the first-match rule. [Edit](src/Edit.antt)
  preserves the lookup through a write when matches share the target bucket.
* [Candidates](src/Candidates.antt) proves a sufficient rule. If every
  skipped row is a definite miss, the positions and the refusal flag
  survive. The flag says whether any test gave up. Two such rows can
  supply the same flag. No perfect hash is required.
* [Append](src/Append.antt) uses the definition's lists. An old index
  still addresses its old declaration. Only the new suffix moves. An old
  world selects the same prefix. This says nothing about a changed
  binding elsewhere or a whole imported image.

A key for a recorded run also depends on the chosen observation.
[The driver](check.ts) executes the same repository fixture in two
directories with identical source bytes and relative arguments.
The exit status and stdout agree. The diagnostic contains its absolute
location. Replacing only the root makes the two diagnostics agree.
A cache of exact output must retain that dependency.

From the repository root with Bun and absolute paths in `JULIA`
(1.14.0-rc1), `RATTLE` and `ANTT`, run

```sh
nice -n 19 bun docs/frontier/rfc02/lookup-order/check.ts
```

The proofs cover ordered lists and their indexes. They do not prove a
speedup, certify an existing cache or license skipping an arbitrary
[competing method](../dispatch-guards).
