# Twenty callers

From the repository root run `bash docs/frontier/rfc02/round-1227/check-one-call/round2/run.sh` on this
machine with EVAL_WORK set to the scratch directory. The command uses
rc1 at -O1 on one thread with no startup file, and rc2 only for the
pointer replay example. Each stage has a separate time limit. The last
check runs without cache. The two printed scratch paths contain the
draw and traces, then the generated AnTT project.

## How to read the evidence

1. `draw.jl` only parses and infers. Compare all three output files with
   the freeze at 307d31efe. See RULE.md. Ticket numbers start at one.
   `picking.jl` rechecks the signature, caller and marked edge.
   `inspect.jl` prints short prefixes of optimized bodies if run separately.
2. `paths.jl` looks for the exact caller, statement and target in the
   Julia tracer. An occurrence in a stopped prefix counts as observed.
   The write, directory change and file lookup are never executed.
   `nested.jl` records calls inside other tickets, excluding both string
   training runs. It saves argument bytes, index and originating ticket.
   The tracer is separate from the proof.
3. `prove.jl` keeps Julia's type tags. For the selected signatures it asks
   Julia to optimize a literal proposal if the stock body is longer than
   a single return. In generated `src/Decision.antt`, `full` covers every
   argument at the signature. Five take only type objects whose types
   identify them exactly. `point` is for one call. A return budget adds
   512 moves to the tracer count because the machines can differ.
   AnTT requires an actual return. See `src/Compare.antt`.
4. `guards.jl` maps optimized decisions. Labels 10 and 14 denote the
   initial iteration and length guards. Label 110 denotes the wider
   guard for ticket 10, frozen in `widen.jl` at 7cf99b9ff. It trades
   the sampled size and first byte for a character computed on the fly.
   `src/Guard.antt`, `Window.antt` and `Gate.antt` check both outcomes.
   `nothing` requests a retry. `Retry.antt` gives a driver with a scratch
   task and checks its observations even on a miss. `Caller.antt` proves
   the wider guard locally. It checks the entire state at the return,
   including the caller and the rest of the heap. The nested calls
   motivated this stronger theorem after the trace counts were frozen.
   The source can take either of two branches. The proof uses a witness
   of 707 moves on ASCII and 728 on a stray continuation.
5. `power.jl` asks AnTT for `Power.q` with the base still symbolic. The
   script uses the old expression reader, shares identical products
   and optimizes a Julia function. `Exponent.antt` checks the result
   against both the drawn call and Julia's surface spelling.
6. `replay.jl` runs closures made from the exported IR. `corpus.jl`
   generates `src/Corpus.antt` to recheck all other literal sites and
   nested argument snapshots. Each hit has two successful returns and
   a check that the source is still running after 600 moves. Each miss
   returns nothing with the heap unchanged. `boundary.jl` isolates a
   limitation of replay on bodies with an inlined foreign call.

The main command checks the new results. To repeat the previous reader
separately run `bash docs/frontier/rfc02/round-1227/check-one-call/round2/baseline.sh`. This uses the first
round unchanged. Its deadline covers the entire previous test driver
including the prior examples. On a busy machine a timeout may occur
earlier. Inspect the logs as well as the exit status.

The proofs use the definition copied unchanged to scratch and a single
exported image. They assume quiet sequential execution. The image,
method coverage, translation, compiler metadata and native execution
are outside the proof. A live engine would need to establish the image
and world, intercept entry and implement retry. Counts of definition
moves exclude those costs and do not measure elapsed time.
