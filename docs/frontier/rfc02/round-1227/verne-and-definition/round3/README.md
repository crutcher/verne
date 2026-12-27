# A decision tree from a Julia call

From the repository root, use the toolchains in [the rules](../../RULES.md)
and the [round one setup](../README.md). Set `EVAL_WORK` to an existing
absolute scratch directory. The default yardstick is
`/opt/verne-yardstick/corrected`. The archived binary is its
sibling `main-pace/verne-head`. Override them with `YARD` and `VERNE`.

```sh
nice -n 19 taskset -c 0 bash docs/frontier/rfc02/round-1227/verne-and-definition/round3/check.sh
```

The command prints the path to a new scratch project. It repeats the
[draw](DRAW.md) and compares it with [lot.tsv](lot.tsv). It exports
the Base methods in one image using the sampled calls and additional
orderings. It reconstructs Julia files and AnTT proofs from [trees.json](trees.json).
It runs the archived binary on the original calls and the translated
clients. It checks the proofs with one thread, a memory cap, no holes
and a timeout of 117 seconds for each proof file.

- Pass ticket IDs after the command to select translations. Use
  `D0617 Control` for the shortest tour of branches and writes.
- Set `FRESH=1` to check all imports again without using the cache.
  For separate batches set `CHECK=0` when preparing the project.
  Then use `FRESH=1 nice -n 19 taskset -c 0 bash docs/frontier/rfc02/round-1227/verne-and-definition/round3/verify.sh DIR MODULE...`
  with its printed directory and names from `DIR/check.list`.
- Set `LEARN=1` to regenerate the proposals from the definition, then
  compare them with the saved proposals. This is much slower. Each
  normalization runs separately with a 102 second limit.
- Set `PROBE=1` to print the set trace through the first symbolic
  Boolean into `DIR/set-probe.raw`. It also tries to print the unresolved
  minimum call. [buckets.jl](buckets.jl) traces the exporter’s Julia
  interpreter separately. The two step counts differ.
  [capacity.jl](capacity.jl) tests the spare capacity objection in rc1.

## What enters a proof

[explore.ts](explore.ts) asks AnTT to reduce [Cuts](Cuts.antt) with
independent word variables. A concrete execution supplies Boolean
choices. For each nonconstant test the reader queues the other
continuation too. It reads the type and words of the answer and the
final cells. It handles single vectors, simple word comparisons, word,
Bool, pair and range results, and a straight-line return of the first
argument by reference. Its parser for printed terms is experimental.
Neither the reader nor its choice of steps can approve a result.

[prove.ts](prove.ts) writes each ID's Julia file and AnTT module. For
the largest cases it splits the module into `IDSource` and `IDTarget`
which import the same `IDAnswer`. Three checks matter.

1. `input` reads all the independent words back at entry. The exporter
   supplies the object numbers. [Layout](Layout.antt) follows each argument
   to its backing object in the modified state. It checks the offset,
   length and every cell at that address.
2. `definition` starts at dispatch. It splits at the proposed moves
   and rejoins every path by conversion. It checks the return and all
   objects already present in the heap, including array headers and
   backing stores, with no host traffic. See [Observe](Observe.antt).
3. `target` starts at statement zero with the same words bound as
   globals in the prelude. It parses the entire emitted file and calls
   the method. Where needed, the first statement computes a tuple of
   comparisons. A lemma handles the rest for arbitrary Booleans.
   The proof of the complete file must match that lemma by reduction.
   [Target](Target.antt) connects signed order and checks success, empty
   output, unchanged foreign state and every input global after the call.

Both conclusions use the same `shared` tree of [paired answers](Match.antt).
For reversal the return tag 1 means a reference to the first argument.
The client assigns the changed globals from the returned tuple. The
claim covers this scalar layout. It stops before installing the method
inside a caller with a live array. For the missed method [SetSample](SetSample.antt)
checks the concrete run and [Bounds](Bounds.antt) checks a symbolic guard.

The image, generated type declarations and association with source code
are external inputs. Native numbers, characters and strings are trusted.
The binary test uses the yardstick snapshot. The target proof uses
the later evaluator spec at `512cc8b03`, with the staging limitations
described in round one. Machine code and the generic Julia optimizer are
outside the claim.

## What supplied the idea

The source-side precedent is `docs/frontier/rfc02/unknown-inputs/src/`,
especially `LotSearchProof.antt:39–42,71–73` for a whole search method
and `LotSearchPath.antt:78–93` for a split. Reading the surviving writes
along with the return came from the sibling worktree's
`docs/frontier/rfc02/round-1227/check-one-call/REPORT.md:9–19,40–45`. The binary and the
screening columns are described in `main-pace/README.md:2–4` in the
yardstick. This experiment takes both paths through to the other
evaluator on a fixed layout.

[Place](Place.antt) goes past the Boolean reader on the missed call.
It checks a cut on the masked integer, with one proof for each possible
offset, then checks which object and byte the move reads. This is
handwritten. It says nothing about later reads after insertion.
