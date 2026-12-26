# Runtime state driver

This binary reads local fixtures and calls the same `run` for every state.
The theorem starts at the Rattle state and log. The exporter, reference
answers, file format, timing and comparison are outside that statement.
Use only fixtures from the matching definition.

From `all-by-script/`, with `EVAL_WORK` set and the engine generated,
run the following. The last command uses the samples from [examples](../examples/).

```sh
nice -n 19 bun driver/generate.ts
nice -n 19 bazel build //docs/frontier/rfc02/all-by-script/driver:play
nice -n 19 bun driver/check.ts --repeat 100 "$EVAL_WORK"/programs/Direct.t*.json
```

Each input is a JSON object with `id`, `state`, reference `moves` and
`expected` (an `Option Ending`). A value is a decimal string or a
constructor with `ctor` and `args`, as in [the evaluator](../../evaluator/answer.ts).
The optional `log` contains pairs of a numeric thread index and an input
value. A missing entry means quiet on thread zero. A natural outside
`u64` fails packing before the run.

`wire.ts` checks shapes and packs the state and log as little-endian words.
`generate.ts` writes a reader and writer from the core. The binary encodes
the data again and checks every word before timing. It runs once to obtain
the report, then times repeated runs from the same initial state. Times
include cloning the root pointer and dropping the final reference each
time. The last column displays the ending. Only `over` with the reference
move count and exact constructor tree counts as agreement.

Use `--budget N` to override the default of one more than the reference
move count. With a single input, `--dump NEW.json` saves the final state,
unconsumed log and remaining reference count for another invocation.
The destination must be new. A resumed run starts from the reloaded state.
