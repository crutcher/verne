# A second exponential

From this directory in the supplied worktree, with EVAL_WORK pointing
to an absolute scratch directory, run

```
nice -n 19 taskset -c 17 bun run.ts --cold
```

Omit `--cold` for incremental checking. This needs the installed rc2
Julia, Bun, GNU diff and the mounted AnTT toolchain. The command writes
the generated projects in `$EVAL_WORK/second` (exp2) and
`$EVAL_WORK/again` (exp). Each contains `src/Lib.antt` and a check log.
It leaves the first two rounds untouched.

* `capture.ts` reruns the earlier typed extractor for exp2. It compares
  the table in the loaded image to the tuple and the saved source. It
  reads the selected method's Linux x86-64 bytes and literal pool at
  fixed offsets. The byte interpreter checks addresses. `grid.jl` runs
  the accuracy grid in that same process. `run.ts` also rechecks the
  saved exp typed graph against the installed Julia.
* `budget.ts` reads the typed instructions and packed words. It proposes
  integer bounds in units of 10⁻²¹ except for radius (10⁻¹²) and final
  spacings (10⁻⁵). Its fixed-point arithmetic can truncate. The proposals
  must pass independent exact inequalities in AnTT.
* `port.ts` uses the original modules in `../src` as templates. The
  generated `Basis.target` denotes x times log(2). See `Kernel.distance`,
  `Reduce.reduce`, `Restore.restore` and `Exp.clip` for the main steps.
  `All.all_finite` proves the typed result, `Certificate.from_bytes` links
  it to the loaded sample. The input and output model is that of the
  first two rounds. It abstracts away traps, flags and runtime effects.
* `Blocked`, `Miss` and `Reach` challenge unchanged reuse. The original
  interpreter is copied into `Original` solely for the rejection lemma.
  The line comparison uses GNU diff's minimal insertions and deletions
  for each file. It counts comments and blanks. Generated data, the
  graph itself, module lists and that extra interpreter copy are excluded.

Only the two recognized specializations are in scope. The arithmetic
model for each, integer bounds, decoder, table layout, choice of
approximation and proof templates are authored. The generator has no
general method for discovering them. Selection of a method, capture of
memory and agreement of the instruction model with the processor
remain external assumptions.

The two images in `src/Image.antt` are pinned to this installation,
one with `-C x86-64` and one with its default CPU. The replay requires
an exact match. `find.jl` searches five neighborhoods of the subnormal
range. `src/Double.antt` checks the winning input, the two returned
neighbors and which of seven fusion choices makes the difference.
`flags.jl` separately observes the floating-point status flags. That
observation is outside the return-value model.

## What the program knows

It recognizes fixed positions in the 44 typed operations. The earlier
index lemma gives an error of at most 0.500000001 in choosing the
integer, and bounds its magnitude by 275521. The log bracket, shape of
the degree-five cancellation, bound on the low part, and size estimates
in Restore are supplied. The code chooses how much error to allow at
each stage. No optimization claim is made.

| Quantity in units of 10⁻²¹ | exp | exp2 |
|---|---:|---:|
| Reduction error in the exponent | 302 | 151 |
| Polynomial against fifth-degree series | 2410 | 2468 |
| Tail | 18 | 18 |
| Evaluation rounding | 302 | 302 |
| Kernel including evaluation | 2730 | 2788 |
| Kernel after moving to the ideal residual | 3033 | 2940 |
| Table, absolute | 414 | 414 |
| Final multiply-add | 603 | 603 |
| Omitted cross term allowance | 303 | 303 |
| Relative error before the last rounding | 4368 | 4274 |

Intermediate totals overlap. The last line includes slack for converting
absolute errors to relative ones. AnTT checks the combined inequality.
The table search works on the floor of the scaled sum of the two words.
Radius 413 around that integer gives error at most 414 for the sum.
The independent exact checker verifies every row by integer powers.

The generator performs textual specialization. Of the proof lines
counted as unchanged, 249 are in three whole unchanged files, LogStep,
Ops and Scale. The rest are unchanged portions of adapted files.

The inherited LogStep comment about two negative reduction literals
refers to exp. For exp2 these same fractions only bracket the logarithm.
Its actual typed reduction uses −1/256 and +0. The typed graph is
extracted with `-C x86-64`. Both images are checked against instances
of that one graph. The replay reuses the saved exp images from round
two when checking the recomputed exp budget.
