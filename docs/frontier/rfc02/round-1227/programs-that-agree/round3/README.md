# Cross tests at their inputs

From the repository root, on the original x86-64 machine, run

```sh
nice -n 19 taskset -c 6 bun docs/frontier/rfc02/round-1227/programs-that-agree/round3/run.ts
```

This needs Bun, GNU time and timeout, Julia installs at
`~/.local/opt/julia-VERSION`, and the read-only corrected yardstick under
`/opt/verne-yardstick`. Use a permitted CPU in place of 6 elsewhere.
The driver checks source hashes before running any test text. It starts
one single-threaded Julia per family and per witness release, sequentially.
The timer includes startup, compilation and the checks inside that process.
Add user and system seconds for CPU time. Host-side generation is separate.

Pass a family name after the script to run just that part.

* `controls` first replays the selected source assertions behind the
  derived string laws, including the original valid reverseind loops.
  The tests embedded in transport, boundaries and source also check their
  own baselines. These controls add no trials to the reported yield.
* `transport` extracts a call and its expected result from each selected
  assertion. The chosen vector or string literal is the slot. A factory supplies variants.
  Compare both before and after translating keys and axes. A shift changes
  the starting index of findprev as well. For the backing tests compare
  Symbol conversion and the empty identity separately.
* `boundaries` takes the alphabet and reverseind equation from Julia's tests.
  It compares strings with Char sequences. Prediction errors count disagreement
  with the byte ranges in [the draw](DRAW.md). The predictions never set the
  observed counts.
* `source` generates every nonempty subset of the reviewed edits. Bits
  1, 2, 4 and 8 mean rename, swap, add and wrap. Each module has fresh
  globals. A baseline mismatch stops the survey. These scripts do not
  inspect module names or each other's methods. This is a bounded source
  transformer for the listed sites. It cannot decide independence in general.
* `search` checks character searches and lazy iteration on the attaching
  pairs. See the separate [follow-up draw](FOLLOWUP.md).
* `archive` counts answer and attempt filenames in corrected/said. It
  does not supply the oracle or contribute trials.
* `versions` replays the reduced public calls on three other Julia releases.
  It makes no inference about versions where a feature is absent.

The script prints measurements. Deciding which promise applies still takes
a reader. See the draw for denominators and the report for the decisions.

## Check the prediction

`predict` uses [the longer draw](PREDICT.md). It projects each Julia Char to
one of three tags. The character is a lone continuation, a prefix that
can accept another continuation, or closed. A closed group can still
be invalid Unicode. A lead byte with enough continuations can encode
an overlong sequence.

[src/Lib.antt](src/Lib.antt) models the manual's six byte patterns.
The two ordinary cases share the tag for bytes which cannot start or
extend a group. Decoding from the right lets a lead take a bounded
number of initial lone continuations. The proofs `necessary` and
`sufficient` characterize every possible tag sequence. The second
constructs one representative, discarding payloads. It does not show
that every choice of payload is possible.

The driver uses `antt nf` to read the nine answers from `table`. In a
reversal, check adjacent input characters in the opposite order. A
forbidden adjacency makes that exact tag sequence impossible. The
claim that this predicts Julia's specific reverseind answers is tested.
The theorem does not cover Julia's decoder, the projection code or the
index calculation.

`proof` checks the standalone project with `--no-cache`. This comes
last in the default replay. Set ANTT to override the path in predict.ts.
The std mount in antt-project.json points at the local AnTT library.

As a diagnostic for the one failure, check an empty product too.
base/reduce.jl lines 344 and 354 suggest prod of a typed empty vector
will fail through the same one method, even when the same product with
an explicit empty string as init succeeds. A successful implicit product
would refute this consequence. These witness checks add no draws.

## Audit the denominators

The commits for the three draws are `f88ab827b`, `dd6827d23` and
`2b68ca247`. The fourth trial family is the first follow-up. The fifth
is the longer prediction. The proof was written **after** the two-byte
run. The longer inputs can contain the original failing bytes. This
tests a prediction about new combinations of the same sources, with no
claim of statistical independence.

* Fourteen vector oracles times seven representations give 98. The text
  oracles give 14 × 6 = 84. The identity and Symbol tests give 2 × 5 = 10.
  The unannotated string constructor appears at strings/annotated.jl:156,
  just above the repeat example cited in the draw.
* Use the three independent counts in boundaries. Each examines 65,536
  pairs. Count a failure once per pair per law even if several indices fail.
  Index absence and applying filter twice are diagnostics.
* Seven programs have all four edits. Two have three. The 119 results are
  over distinct masks on each original. Only stdout and normal completion
  count. The nine unmodified baselines come from both rc1 records per id.
* Six search tests and two iterator tests take 3,584 pairs each.
* The long draw uses every distinct concatenation of two seeds, including
  self-pairs. It counts a string once even if several cuts produce it.

References to the manual and devdocs are relative to the rc1 source
tree’s doc/src. Julia library and test paths use the installed share/julia.
