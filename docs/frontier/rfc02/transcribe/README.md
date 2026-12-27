# The definition, as the specification of Rattle code

**A Rattle crate can name the functions of `../definition/src` in its contracts as they are,** with no copy and no line of the definition changed. `definition/BUILD.bazel` and `definition/antt-bazel.json` make it a library; this crate lists it under `logic`.

What is here: every type of `State.antt` as a Rattle type whose model is the definition's own type, and 38 total functions with exact contracts, such as
`(result, s.new) ≡ perform me (jmemory.put_cell r.now i c) s.old`. Among them `same_ty`, `nth`, `add_int`, `slt_int`, `load`, `read_cells`, `put_cell`, `write_cells`. Nothing is assumed.

| Measured, 2026-12-26 | |
|---|---|
| Rattle for each line of the definition | 3.5, or 4.1 with the copying functions |
| Proof for each line of the definition | 3.2; for memory 5.5, for the rest 1.2 |
| Check again after an edit | 3 to 6 s; 11 to 12 s after one of the definition |
| One call | `add64` 0.4 ns, `add_int` at any width 20 ns, `load` 76 ns with 16 objects and 3.7 µs with 1,024, since the heap is a list as in the definition |

**It is a trial.** No whole move of the machine is here, no new objects, no choice of methods. `put_cell` and `write_cells` need the heap in order, and nobody has shown that a real image's is.

```sh
bazel build //docs/frontier/rfc02/transcribe      # with its proofs
bazel run //docs/frontier/rfc02/transcribe/bench:transcribe_bench   # the times
```
