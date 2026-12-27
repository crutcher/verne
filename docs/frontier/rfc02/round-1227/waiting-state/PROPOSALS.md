# Issues to file, in order

Paths start at `docs/frontier/rfc02/` unless they name Julia's tree.
Run the commands from the worktree root.

## 1. The comparison tool can report silence when Julia warns

**Ran.** The four imports in [import.jl](./second/import.jl)
each write a 92-byte warning. All four rows from `--alone` have empty
stdout and stderr fields. The four warnings escape to the tool's stderr.

```sh
J=/opt/julia-1.14.0-rc1/bin/julia
nice -n 19 taskset -c 17 "$J" -O1 --startup-file=no --threads=1 -C x86-64 \
  docs/frontier/rfc02/definition/tools/export.jl --alone docs/frontier/rfc02/round-1227/waiting-state/second/import.jl
```

**Read.** `definition/tools/export.jl:677–693,823–831` redirects file
descriptors and reports per-call bytes. It misses this native warning.
**Guess.** Start with a subprocess per test as an independent check.
Close when both native and Julia writes reach the right row, once, in
order, with a silent call on either side. Test pipes and regular files.

## 2. Keep a suspended read's destination alive

**Read.** `same-state/src/Support.antt:218,243,434` describes the old
state. A public `read fd n` hides the pointer retained by
`Pending.receiving` (`definition/src/State.antt:219–230`). A collector
that follows only visible requests misses that route to the buffer.
This is a migration risk. The definition does no collection.

**Guess.** Regenerate the reference traversal
(`same-state/README.md:49–53`). Include a suspended event handler and
a saved loader reply. Close when collecting between request and answer
preserves the resulting bytes and reachable state up to renaming, even
with the only remaining reference in the saved operation.

## 3. State which primitive rows can suspend

**Ran.** [The inventory](./third/run.ts) finds 26 direct requesters.
**Read.** The table's `asks` class has 43 rows. Six direct requesters
lack the `A` touch, including both GC counters, classified as inert
(`definition/table.tsv:182–183,240,243,296,385`). A driver cannot use
either column to decide where it must be ready to stop.

**Guess.** Generate a separate suspension flag from the implemented
rows. Begin with `_import`, which asks only on a warning. Close when
every row marked unable to suspend is checked to exclude `Next.asks`
on its own move. Count a forwarded call at the move that actually asks.

## 4. Test a growing vector through its old view

**Ran.** In [window.jl](./window.jl) the old view loses its item.
Both arrays still share the original memory. Their offsets become 1
and 8. Both release candidates print `42, false, false` first.

```sh
for v in 1 2; do
  nice -n 19 taskset -c 17 /opt/julia-1.14.0-rc$v/bin/julia \
    -O1 --startup-file=no --threads=1 -C x86-64 docs/frontier/rfc02/round-1227/waiting-state/window.jl
done
```

**Read.** Julia's `base/array.jl:1185–1208,1422–1427` moves and clears
the old slot before the append copies its source. Checking only the
destination misses the old view. **Guess.** Turn this into an engine
comparison across several offsets. Close when the old and new views,
their shared storage and every assigned slot agree with the reference,
both when growth reuses memory and when it allocates.
