# Check the winning body and the starting state

**The promise.** For a named program, initial world and calls, the image must supply Julia's answer to each observation the definition uses, or stop before using an uncertified answer.

**Ran** — Repeat all experiments from the root with `nice -n 19 bash docs/frontier/rfc02/round-1227/check-an-image/run.sh`. It regenerated four images with the unchanged exporter. The final `antt check --no-cache` accepted all 11 modules, including the images, with no holes. Paths are under `docs/frontier/rfc02/round-1227/check-an-image`, except `tools/` under `docs/frontier/rfc02/definition`.

## A check independent of the exporter

**Proved** — `src/Checks.antt:30–57` gives these results with no host traffic. The small image was made with only the false probe.

| Entry | Small, ordinary | Small, guarded | Wide, guarded | Fresh rc1 (*ran*) |
|---|---|---|---|---|
| `via(false)` | — | 99 | 99 | 99 |
| `via(true)` | 99 | stops | 42 | 42 |

The wide proof also covers every Int64 word for `pick` and `Base.abs`, including the minimum. It computes increment modulo 2⁶⁴ and conditional two's-complement negation. These are theorems about the definition on these images.

**Ran** — Even requesting the missing key explicitly failed. AnTT reported two independent mismatches. It found a return of 99 where Julia's winning body has three statements. `Main.+` was unknown even though `Base.+` was present.

**Read** — `tools/running.py:54–58` passes every positive choice. The independent checker (`reflect.jl:46–144`) loads the program separately and asks rc1 for each winner at one world. That Julia process never reads the image. AnTT resolves the image's own function numbers and checks constant bindings, scalar widths, singleton declarations, body name and home, slots, arity, code and static arguments. The six wide queries include `flipsign` with static argument Int64 (`env.sh:13–14`).

**Read** — `src/Gate.antt:65–97` admits only those exact receiver and argument tuples in the initial world. It refuses separate method-fit requests. A finished guarded proof establishes coverage for that entry. Always regenerate expected answers and check **all** goals. A supplied ticket could simply repeat the image's answer.

## Agreement can hide a changed start

**Ran** — In `cases/state.jl` the first call returns true and changes a cell from `Left(0)` to `Right(0)`. Export says false with no disagreement note. **Proved** — `src/Changed.antt:23–45` follows the cell to `Right(0)` at startup. The label and replay both give false.

**Read** — Plain batches check no setup roots before the first run. The toy runs first. Settling reruns the changed program and overwrites its note (`tools/export.jl:731–740,915–935,1328–1332,1348`).

**Ran** — Earlier snapshots alone would also fail. The two types above compare alike. In `cases/edge.jl` a reference to root two becomes integer 2. Both snapshots are `[1,2,[2],[7]]`. **Read** — `tools/export.jl:835–856` drops type tags and numbers references with ordinary integers.

**Ran** — Fresh Julia distinguishes independent binders and opposite `using` orders and returns true on the first lamp flip. **Proved** — `observations/Questions.antt:47–58` finds merged binders, identical order and a false label. The order probe alone establishes no change in program output. **Ran** — All 91 bytes of the C warning in `cases/warn.jl` escaped to outer stderr. The Julia write and both silent controls matched.

**Read** — `run.sh:35–54` checks fresh evidence on this branch. Trust remains in repeatable loading, rc1 reflection, the translator, AnTT and primitive semantics. Use only the stated scalar roots on their own fixed image. Equal event counts cannot identify worlds across images. The mapping is from rc1 after loading to the complete initial event prefix. No certification of method identity, reflection, mutable programs, changing worlds or the outside corpus.

**Guess** — Let discovery propose roots and queries. Independently reload before any call and compare a typed graph with shared references. Even a complete Base archive would still need that check.
