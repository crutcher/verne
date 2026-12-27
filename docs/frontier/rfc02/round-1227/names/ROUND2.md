# One more relay changes the integer

**A search limit can change a completed run.** An import runs out of steps inside a comparison and finishes anyway. The later read takes just two hops and returns the wrong integer.

| Relays | Julia rc2, all four clients | Definition, second import | Definition, final read |
| --- | --- | --- | --- |
| 18 | 1 | accepted | 1 |
| 19 | 1 | conflict warning | **2** |

*Ran* Julia’s own `test/rebinding.jl` 1227–1253, then reused its four client modules unchanged. Each brings in `Source.a` and then the very same binding through `Reexporter.a`. The second route should win. I lengthened the first route with named imports. Before reading, I redirected its last relay to an equal constant in `Other`, then changed that constant to 2. In editions 1.13 and 1.14 the relay reads 2. All clients still point to Reexporter and their functions return 1.

*Proved* in [Replay](./round2/src/Replay.antt), `at18` and `at19`, for both editions and all four combinations of `using` and `import`. These are the definition’s operations on `a`, one client at a time. I supplied module numbers. Translation and compilation are outside the proof.

*Read* [Globals](../../definition/src/Globals.antt) 180–219, 239–265 and [Define](../../definition/src/Define.antt) 706–719. The first request checks 19 relays and Source. The second checks Reexporter and Source. Both fit. But comparing the **old** route starts at the client. Its list of 20 places ends just before Source. The value search also runs out. Both comparisons fail, leaving the old route installed.

*Proved* in `control19`, `oneMore` and `retry19`. Keep even the truncated lists fixed. Change only the old value search. At 20 it gives `too_deep` and the final read returns 2. At 21, or with the search below, it finds Source and the read returns 1.

## Two attacks on the replacement

I [committed the falsifiers](./round2/KILL.md) first. A helper given the claim without my rationale found the destination check and attacked both search rules.

*Proved* in [Visits](./round2/src/Visits.antt) against the real resolver on event lists. Whether Julia produces these lists is open.

- `lost`. Visit each place once and a known miss can swallow a notice about an incomplete image. A later direct visit should deliver it.
- `changed`. Keep independent visited sets for paths that pass or suppress that notice. A cycle can re-enter the root in the other mode. Two equal types trade places. The winner carries binder 3 instead of 4.

*Guess.* A visit that can pass a notice covers both modes. A suppressed visit covers only itself. *Proved* that this works on the two attacks and the long reimport. General correctness remains open.

## What to build

**Require completed decisions to survive a larger search budget.** Round one’s [Solver.exact](./src/Solver.antt) *proved* agreement with the flawed rule on ordinary histories. Stop before committing on incomplete evidence. Include path searches. *Read* Globals 134–145, 168–169, 211–219. Both `way` and `trail` silently truncate lists. Replace the cap with a proof that the new search preserves agreement, the first value, its source if unique and whether an unblocked path reaches missing data.

*Proved* in `watched19` and `immediate19`. Reading just before or after the reimport stops this run. A probe can hide the bug. *Read* [graph.ts](../../names/graph.ts) 44–45, 110–119. The generator uses two to six modules and inserts probes from seed 5000. Test long routes without intermediate reads too.

*Read* another surprise in [export.jl](../../definition/tools/export.jl) 124–131, 969–971, 998–999. The image sorts `using` edges by module number. Opposite orders of the same pair become identical. *Guess.* This could erase round one’s binder difference. I did not run the exporter.

*Ran* the [single command](./round2/README.md#reproduce) on one core. AnTT checked 37 declarations without cache, rejections or holes.
