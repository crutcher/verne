# Specialize a real Base method on the Julia definition

From the worktree root run

```sh
docs/frontier/rfc02/round-1227/unknown-input/round2/run.sh --with-flip
```

Omit `--with-flip` to skip the separate mutable-global example. Add
`--warm` to use cached proofs in development. Add `--keep` to keep the
printed scratch directory. The final check defaults to `--no-cache`.
An earlier `nf --shared` may use cached results to propose a file.
The final check reads that file as source. It both computes its
contents again (`Real.generated`) and checks its meaning (`Real.extract`).
It uses the project's native natural, string and character operations.
There are no holes or added axioms.

## Inputs

This worktree lacks the definition directory. The script unpacks only
the needed files from the local Git tree
`208e1d704074c42a0d44bb28c28ed5f689c84df7`. This is
`docs/frontier/rfc02/definition` at `5ba6e0f9faa8c0417ea244b8930b0d56453f3191`.
It adds a project file there. All writes are in a fresh scratch
directory. There is no download, build or change to the definition.
The defaults are the paths and CPU assignment on the desk machine.
`ANTT`, `RATTLE_ROOT`, `JULIA`, `EVAL_WORK` and `CPUS` can point at
equivalent local installations and resources. Use Julia 1.14.0-rc1.
Each Julia and checker command has a 105-second limit.

`image.jl` uses the single-call exporter's operations on two programs
together. Only the callees vary. Both get the signed minimum. This
exercises the exception path as well as ordinary `abs`. The script
rejects omissions, delegation and reported disagreements. It names the
two callees and the type of the lazy message in `Checked.antt`.
`trials.jl` asks native Julia about eight inputs per function, including
positive and negative numbers absent from the export. It writes
`Trials.antt`. Each observation checks the actual step by reduction.
The reference observations compare type and bit pattern on return,
and only type on throw.

## What the checker does

- `Save.antt` records tests after arbitrary blocks. It reads the
  top frame of the first task in the map. The correctness argument
  holds even when this is the wrong task. A missing value, a value
  other than bits, or a payload outside 0 and 1 declines to answer.
- `Discover.antt` proposes waits and statement numbers. It runs two
  concrete states in lockstep and looks for opposite Boolean results
  in single frames at the same program counter. Conditions are hints.
  The schedule is the same on both arms. It need not find all tests.
- `Export.antt` supplies a family of initial states, two probes and fuel.
  The waits and indices in `discovered` check the output of the search.
  They are never fed to it. The real step supplies the unknown-input
  computations saved at questions and leaves.
- `Pack.antt` guesses a first-order program. Its vocabulary is signed
  tests against zero on the input and its modular negative, returns of
  those two terms, and constant endings. It tries the bit pattern of
  −37 at each function separately. The program may be wrong.
- `Saved.antt` is the actual printed module. `Code.eval` plays it
  without the image or a step. The file uses the image's type numbers.
  A reference in a saved exception by itself cannot recover its object.
  `Real.extract` checks all questions and leaves with an open argument.
  `Real.replay` derives equality of the full ending. `Impact.antt`
  compares with a second entry point in the same image.
- `Whole.antt` separately checks a hand-written patch for the **entire**
  state. This needs the two closed final states, including the heap.
  The engine supplies these as expressions independent of its input.
  A runtime could keep them. There is no timing or memoization claim.
  `Shortcut.antt` turns any positive-length quiet run with a whole-state
  certificate into an engine. `Engine.antt` combines the patch and
  saved ending. It uses `Driven.agree` for any other finishing engine.
  `Engine.no_requests` checks the host driver on the same paths.
  `Engine.by_75` applies `Driven.finishes` to every engine prepared
  for that initial state under the same judge.
  Host observations forget the returned value and keep exception type
  names. An interrupt or other input never takes this shortcut.
- `flip/` investigates the single-call exporter's stability test.
  `probe.jl` runs the unmodified `one`, then shows the diagnostic from
  another pair of runs through the same exporter API. `Proof.antt`
  runs the image from `one`. This example shares no image or state
  with the arithmetic experiment.

## Limits

The theorem concerns the definition running this finite image and judge
`ours`. It does not establish native Julia equivalence, completeness of
the image for other calls, or a speedup. Branches can multiply. An
unknown primitive guard can block reduction before there is a saved
cell. An unexpected residual can defeat the little expression language.
In either case there is no reason to expect the file certificate to
check. The correctness lemma for blocks still applies.
