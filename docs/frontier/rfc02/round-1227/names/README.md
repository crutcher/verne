# Names at one world

This folder contains a table-based resolver, its proof against the event-based definition, and small examples. Start with [the report](REPORT.md). All source references below to the original rule are in [the definition](../../definition/src). The supplied `given/` folder is background material.

## Reproduce

From the repository root, check all children of [Lib.antt](src/Lib.antt). The project file points to this worktree and its local dependencies. On another machine change only the mount paths.

```sh
(
    cd docs/frontier/rfc02/round-1227/names &&
    nice -n 19 timeout -k 2s 110s antt check -j 2 --process-memory 4GiB --no-cache src
)
```

The reference programs fit in individual Julia processes. Start a new one for each command.

```sh
j2=/opt/julia-1.14.0-rc2/bin/julia
j1=/opt/julia-1.14.0-rc1/bin/julia
nice -n 19 "$j2" -O1 --startup-file=no --threads=1 docs/frontier/rfc02/round-1227/names/World.jl
nice -n 19 "$j2" -O1 --startup-file=no --threads=1 --depwarn=error docs/frontier/rfc02/round-1227/names/World.jl
nice -n 19 "$j2" -O1 --startup-file=no --threads=1 --depwarn=error docs/frontier/rfc02/round-1227/names/Files.jl
nice -n 19 "$j2" -O1 --startup-file=no --threads=1 --depwarn=error docs/frontier/rfc02/round-1227/names/Order.jl
nice -n 19 "$j1" -O1 --startup-file=no --threads=1 --depwarn=error docs/frontier/rfc02/round-1227/names/Order.jl
```

## Read the calculus

* [Tables](src/Tables.antt) defines a `View` by four functions. Make one from a prefix with `view`. Advance it with `join v (view events)`. Later own bindings override earlier ones. An absence marker contributes only to the absence table. Exports and absence bits accumulate. Plain uses concatenate. The append theorem allows a builder to store versions of these tables instead of rescanning the prefix. No data structure or running time is specified.
* `read n v p k` searches with remaining depth `n` and forbidden places `p`. Its second component matters only on success. A successful constant can have no single source. The declaration of an unassigned constant remains visible along explicit links, but `offered` suppresses it across plain uses. Partial images retain their distinct `not_here` outcome. Preserve depth and the forbidden set in any cache of internal searches.
* [Solver](src/Solver.antt) defines `solve v r`. The request has two fixed keys, the destination's edition flag and the explicit-import flag. `stopped` carries the reason. `got []` is a completed request that wrote nothing. Otherwise append the returned events. The solver follows explicit imports without remembered stops. `route` also takes the successful source of a nonconstant through a plain use, as in `Globals.trail`. The explicit traversal and the source lookup each have a separate bound of 20. The final source can be an additional place. `Decisions.choose` retains the pre-existing-cycle test, shared routes, constant comparison and weak declaration rule. `plan` clears the warning bit in a `takes` answer. `Row.write` retains flag upgrades even when the old source stays.
* `Solver.exact` compares with the projection of `perform` on the original `Define.import_row` for modules and symbols. The theorem requires `Markers.ordinary`. In a `means m x (imported k y b)` event, `m` must differ from `NOWHERE`. The synthetic source `k = NOWHERE` is allowed. For the separate splice result the installed edge must have a real source. No assumption about acyclicity or the absence of overwrites is needed.

## Read the proof

| Module | Argument |
| --- | --- |
| [Snapshot](src/Snapshot.antt) | `Same es fs p` compares the tables except for local bindings on the current path. Induct on depth and the list of used modules. Removing failed provenance commutes with agreement after projecting the result. |
| [Updates](src/Updates.antt) | Appending an edge changes only its own place for a real source. The new first hop masks that place. Two raw blocks commute when their effective writes agree where both write and their per-module use lists commute. `swap` allows common surroundings. |
| [Cycle](src/Cycle.antt) | Rotate a return path one step without increasing its length. Thus every place reachable from a short cycle by explicit edges is on a short cycle. An early stop can hide only such places if its marker is sound. |
| [Markers](src/Markers.antt) | `closed_by` replays only imports. Each retained marker passes a return test in that replay. The new marker passes a possibly shorter search. The reserved module has no outgoing edge there. |
| [Ends](src/Ends.antt) | Every live edge occurs in the replay. Where a replayed edge is absent from the live graph there is an own terminal instead. Its distance decreases along the live chain, so no place repeats before reaching it. |
| [Decisions](src/Decisions.antt) and [Linking](src/Linking.antt) | If a remembered stop hides an imported destination and forbidding it loses no success, then either the old edge already comes back, or the caller would have stopped. Edition 1.14 ignores the bit for event choice in all cases. |
| [Row](src/Row.antt) and [Events](src/Events.antt) | `bridge` computes the row projection. `future` compares the lists of event batches for common request sequences including the reason for any terminal stop. No arbitrary code executes between requests. |
| [Fresh](src/Fresh.antt) | A non-self request to an unbound or weakly declared destination always writes the requested edge if it completes. The two writes to distinct places commute. This uses both successful orders as hypotheses. `after_swap` composes the result with `future`. |
| [Examples](src/Examples.antt) | Mutual fresh links instantiate the theorem. The upgrade distinguishes warning bits. A missing terminal distinguishes editions. In the acyclic example an existing import makes even distinct destinations unsafe to swap. |

## What the programs isolate

[World.jl](World.jl) asks whether an earlier look in only one client affects an old-world query. [Files.jl](Files.jl) uses two `include_string` calls. The root's child is named with `.D` in Julia. In [Files.antt](src/Files.antt) the root is its own parent, so the loader's sibling lookup finds that same child. The host supplies parsed forms. Each equality checks an empty job queue, zero error, no warnings and the sole output. No theorem parses the file text.

[Order.jl](Order.jl) constructs A and B with the first and third tuple parameters bound to the outer variable. Both variables are named T. The constants have identical bound occurrences, but opening the type exposes the actual binder. [Order.antt](src/Order.antt) uses a hand-built event seed and the `UnionAll` field declaration from `PushImage.antt` line 2280. See `Written.antt` lines 20–34 on bound and free variables, `Globals.antt` lines 56–70 and 121–126 on choosing a representative, `Fields.antt` line 190 and `Memory.antt` line 673 on observing it.

C is a control. It shares A's outer variable as its **inner** binder and its last parameter uses that inner binder. Compare the three pairwise identities before interpreting the three-module result. The rc1 source in `/opt/src/julia-1.14.0-rc1/src/builtins.c` lines 195–233 checks pointer equality before the binder environment. In `src/module.c` lines 137–185 and 300–305 the search goes backwards and merges constants by equality. This offers a hypothesis for the rc1 control. No claim about the rc2 C implementation follows.
