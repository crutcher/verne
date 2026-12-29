# Put the Julia rulebook to both descriptions

[The third round](third/README.md) checks all thirty programs from source and
tests a seeded draw from two proposed sets of additions.

See also [the second round](source/README.md) for the expanded source
definition, new proofs, differences and a short repeat command.

Run from the research checkout's root on Linux. Bring Bun, GNU timeout, Julia
1.14.0-rc1 and rc2, a Verne binary from the book's revision, and this tree's
Rattle checkout, AnTT and Bazel setup. See `../from-text/README.md` for the
lowerer's dependencies. Use trusted inputs. The book is a TypeScript module,
and Julia executes the programs.

Give these variables absolute paths. Start with an empty writable scratch
folder. The code reads the archived module and checks the program bodies
against the generated files. Every engine gets the files including comments.

```sh
export EVAL_WORK=/path/to/scratch
export RC1=/path/to/rc1/bin/julia RC2=/path/to/rc2/bin/julia
export ANTT=/path/to/antt RATTLE=/path/to/rattle-checkout
export VERNE="$EVAL_WORK/verne"
cp /path/to/verne "$VERNE"
export BOOK="$EVAL_WORK/tools/typescript/lib/rules_table.ts"
git archive 42b094a7e tools/typescript/lib/rules_table.ts \
  tests/conformance/run/'rule_*.jl' tests/conformance/unsupported/'rule_*.jl' |
  tar -x -C "$EVAL_WORK"
nice -n 19 bun docs/frontier/rfc02/rules/run.ts >"$EVAL_WORK/table.md"
```

Use the matching book revision for another binary. Refresh the notes for
changed programs. The free sets and descriptions of unsupported statements
are specific to these questions. The tool does not infer a rule from code.

Progress and the fresh results directory go to stderr. The stages run in
sequence. Keep space for an exported library, contracts and images. For the
same inputs, repeat just the rendering with
`bun docs/frontier/rfc02/rules/table.ts RESULTS_DIRECTORY`. Each rule's
directory holds the process outputs and exit codes as JSON, the captured
input, the Julia thunks, the exported image and the AnTT observation.
The separate text project holds the checks.

## What counts

* Both Julias use `-O1 --startup-file=no --threads=1 -C x86-64`. Verne runs
  once with each explicit evaluator. Each invocation gets a fresh process.
* The yardstick lowers scripts in rc2, one top-level statement at a time.
  The exporter follows one path to find the code and data to include.
  `JUDGE_ANYWAY` keeps candidates even if that path disagrees with Julia.
  AnTT runs the resulting image with the definition's method guard and
  simulated host. The driver reads the host template in `running.py` as
  text. It asks `antt nf` for the ending and both byte streams. The
  exporter's predicted output never supplies a result.
* The source route uses this checkout's lowerer and the fixed rc1 library
  in `../from-text`. It checks candidate equalities for the book or rc2
  bytes. It can miss a different answer. A stage witness alone never
  establishes printed output. For runtime refusals it checks the reason
  and empty streams. For earlier barriers the driver loses the streams.
* Each direct process, export and replay has a 120 second limit. Replay
  allows five million moves and 4 GiB for AnTT. Source uses 60,000 moves
  per statement. A search limit triggers an equality attempt. An unresolved
  case, missing stage or failed check makes the command exit nonzero.
  A completed comparison can contain disagreements and refusals.
* The book supplies the correction for a bug and rc2's answer for an open
  rule. Free results use trace enumeration, all binary64 addition trees, or
  known spellings of types covering the inferred value. An unfamiliar type
  needs review. The scope is the book's normal, UTF-8 printing programs.
