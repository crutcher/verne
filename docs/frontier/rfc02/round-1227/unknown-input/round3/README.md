# Questions hidden inside a Julia move

From the worktree root run

```sh
docs/frontier/rfc02/round-1227/unknown-input/round3/run.sh
```

The command recreates the sample, exports two images, generates native
comparisons and checks the proofs. It uses a new directory under
`EVAL_WORK`. Add `--keep` to see it or `--warm` to use the proof cache
while editing. The default final check passes `--no-cache` and enables
the definition's native natural, string and character operations.
Every Julia and AnTT invocation has its own limit of at most 105
seconds. The script uses the desk paths, CPU allocation and nice level.
`JULIA`, `ANTT`, `RATTLE_ROOT` and `CPUS` can select equivalent
installations and cores. Use Julia 1.14.0-rc1 on x86-64.

The sources come from the local Git object database, commit
`0837c29007a3af9de17777b4222609f1f9b90786` of the publication worktree.
The command unpacks `docs/frontier/rfc02/definition` and the unmodified
`Save`, `Discover`, `Deep` and `Code` modules from its sibling
`unknown-base`. No network access or checkout is needed. The published
worktree is read only. No change to the definition, no build.

## What counts

The unit of the draw is a distinct Julia Method at one concrete
signature. See DRAW.md and draw.txt. Every argument stays open.
`Inputs` uses all low 64 bits of an unrestricted natural, or an
actual Boolean. A pair is a product with independent coordinates.
We want a small expression for the entire raw ending of the
definition's call, with no interpretation remaining on any arm.
For arrays we also want contents.

The old method permits hand-written residuals, like the published
`Sign` example. The old on-disk format for signed tests has a much
smaller vocabulary. This experiment saves AnTT expressions and
checks them. There is no automatic printer for the new vocabulary.
The counts record successes in this experiment. They do not bound
what another choice of probes or arithmetic lemmas could do.

- `Baseline` checks isnegative, zero, bitwise OR and iterate by direct
  reduction. For firstindex, shift, size and min, the published
  `learn` with two probes must reduce to a single question with two
  concrete arms. `once` uses the published replay theorem. For min,
  `bit` checks the masked comparison on the four pairs of flags.
- `Scan` uses real call operands to mark ordinary branches, ifelse
  and quotient-family calls. It reads these on the original state
  without committing any effects of reading. A second pass filters
  ordinary branches by whether the next program counter differs on
  either of two other inputs. This is a heuristic. It can confuse
  unrelated frames, or miss branches. The proof checks a proposed
  continuation, even if the search was wrong.
- `Guard` contains the Boolean law and the proposed continuation
  for a call returning a value. `Table.table` covers any continuation
  of the binary intrinsic dispatcher `on_two`. It follows the priority
  of the first five selectors. It exposes the two quotient families
  and reuses the original computation elsewhere. `Lookup.certify`
  connects this to an actual move. It must first check that reading
  these operands and resuming the operation reproduces that move.
  The applications in `Division` and `Floor` discharge this by conversion.
- `Division` applies that one theorem to div and rem. `Template` checks
  full state recovery on both calls from the closed runs on (0,1) and
  (0,0) for each function. Only the two inputs, the stored answer
  and the ending change on success. Only the inputs change on error.
  Those templates are expressions independent of the new arguments.
- `Floor` is the proof for fldmod1. The quotient rounds **up**. After
  finding the cuts by hand I checked that `Scan.six` finds the same six.
  The search does not write this proof. The key steps are below.
  `Collapse` then proves that on the path past Julia's initial check
  both primitive guards must succeed, even after adjusting the dividend.
  The resulting expression is `cond (guard p) (pairResult p) bad`.
  It retains the bit arithmetic of Julia's methods.
- `Wall` exhibits two concrete array calls with identical endings
  but different storage. It reads the memory of the returned array
  at offset zero, specifically for these layouts. It is no general
  array observer or proof for an unknown input.

| Move in fldmod1 | Proof step |
|---|---|
| 60 | Branch on Julia's initial error test |
| 131 | Pull ifelse inside the Int64 constructor |
| 156 | Pull the unchecked division guard outside its continuation |
| 255 | Do the same for checked remainder |
| 306 | Pull ifelse back inside the tag to correct the sign |
| 333 | Choose between modulus and divisor for the second field |

The move numbers are counted from boot. Finished states stand still.
When composing intervals, `Floor.cut` instantiates `Discover.rejoin`
to align the two fuel counts before conversion. Comparing the two
partially executed terms directly can be far more expensive.

## Boundaries

`export.jl` and `digits.jl` use the definition's exporter on concrete
calls, including error paths. The two extra methods div and rem
share the scalar image but have no place in the denominator.
`trials.jl` regenerates the draw and checks its identity. It writes
52 independent obligations against the actual definition. The scalar
ones observe native returned bits, flags or tuple components, or the
exception type. For the two array calls the obligations compare
backing cells. None of these trials proves Julia's exporter correct,
or establishes all-input correspondence with native Julia. No timing
claim about execution of the specialized code is made.
