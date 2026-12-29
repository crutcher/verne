# Crossing the two sets of thirty rules

[The first set](../third/book.md) and [the draw](../third/entries.json)
supply the names. All commands below run at the repository root, with
the same tools and environment as [the previous round](../third/README.md).
Use a fresh absolute directory for EVAL_WORK.

## A comparison that changes its middle operand

```sh
nice -n 19 bun docs/frontier/rfc02/rules/cross/compare.ts
```

This runs the two core_chain and core_saved scripts below through the
source definition, rc2 replay, Julia and both Verne engines. It takes a
few minutes. Compare both lines of each answer against false followed
by 0. To select a different pair, for example the zip and its loop,
use `SEED=short_ranges nice -n 19 bun docs/frontier/rfc02/rules/cross/compare.ts short_zip count_zip`.

## Values in braces

```sh
nice -n 19 bun docs/frontier/rfc02/rules/cross/parameters.ts
```

This builds a fresh library and checks twelve equalities from source bytes
through the definition. A rejected input must end with a TypeError and
empty streams. A stop cannot prove that. The two declarations for the same
named tuple containing 1 test that the field declaration matters. Other
examples vary the depth and mix the two kinds of tuple.

The rule follows Julia's is_nestable_type_param in src/builtins.c, lines
1971–1999 of the rc1 source. At the outer level a type can itself be a
parameter. Within a tuple we follow the declared types, descending through
a named tuple's second parameter. Symbols and modules are allowed alongside
bits types. There is no need to ask the value of a field or guess a depth.
These tests supersede the affected observations in the previous round.

## Pair experiment

```sh
nice -n 19 bun docs/frontier/rfc02/rules/cross/run.ts
```

Set RC2 to the Julia 1.14.0-rc2 executable. This part needs only Bun,
Julia and EVAL_WORK. Each program runs in its own module. The ledger
in `$EVAL_WORK/cross-all/pairs.tsv` has one row per unordered pair.
The two observations of each program are in result.tsv. Read the exact
source and intended law by id in cases.json. The status `error` means
the comparison itself did not finish. Only `different` is a lead.
Run one family by adding save, arrays, control or numbers to the command.

* stock.ts supplies one calculation and an operand position per rule.
  Pass an integer observation of one rule to the other. Compare that
  use with computing it once first. The direct operand also counts how
  many times it is demanded. Prefer a control or assignment context in
  choosing the direction. Test one direction per pair.
* arrays.ts, control.ts and numbers.ts ask more specific questions.
  For example, they compare the number of values a zip actually takes
  with its advertised length, and a read of a name with a saved value
  across a change to that name. These cases include existing bugs,
  controls and conjectures where the book is silent.

The first test is weak. It checks a property of substitution for this
operand. A stable wrong result on both sides passes. It also hides
reads inside a function call, which Julia tends to save. The other
families expose names, locations and iterators directly. The issue
count must come from inspecting and reducing disagreements.

After running all four families, run `bun docs/frontier/rfc02/rules/cross/account.ts`
in the same environment. This identifies repeated observations of a
single problem, including three calls with both a moved positional
argument and a moved store. It also reports how many pairs have
specialised tests. The labels in readings.tsv record a reading of
the original experiments. They are for triage. For another Julia build
inspect the actual outputs again.

## Reduced programs

See [the results for all twenty scripts](witness.md). Use the same
environment variables as for the first set of thirty. The following
writes the small scripts, runs both Julia versions and both engines,
and compares the result with the definition on rc2's lowering.

```sh
x=docs/frontier/rfc02/rules/cross
nice -n 19 bun "$x/witness.ts"
q="$EVAL_WORK/witness"
export BOOK="$q/files.json"
nice -n 19 bun "$x/../direct.ts" "$q"
JULIA="$RC2" EXPORT_SECONDS=600 nice -n 19 bun "$x/../export.ts" "$q"
NF_SECONDS=700 nice -n 19 bun "$x/../image.ts" "$q"
JULIA="$RC1" nice -n 19 bun "$x/source.ts"
JULIA="$RC1" SEED=short_ranges nice -n 19 bun "$x/source.ts" empty_zip short_zip empty_take skip_zip count_zip
nice -n 19 bun "$x/results.ts" witness
```

The source test passes the bytes to the front end. It makes conjectures
about output and checks them by reduction. Only a checked equality
counts as a result. A missing library row, a refusal and a conjecture
left open all leave the output unknown. Use SEED to choose a Base sample
from [snapshots.ts](../third/snapshots.ts) and pass specific program names
after source.ts to try that sample. PROJECT can point at a scratch
library already built with the same settings. Run one check per project
at a time.

For the twelve parameters substitute parameters.ts and
`q="$EVAL_WORK/braces"` above, omit source.ts and pass braces to results.ts.
For examples from the definition itself use programs.ts, programs and
the same omission. P01 can hit the default limit on AnTT values.
Even 10 GiB was insufficient on the trial machine. To repeat that attempt
on its own, with BOOK still set to the programs manifest,
run the following on a machine with at least 12 GiB available.

```sh
NF_MEMORY=11GiB NF_VALUES=10GiB NF_SECONDS=1300 nice -n 19 bun "$x/../image.ts" "$q" p01
```

To check the original thirty source equalities use
[bookcheck.ts](../third/bookcheck.ts). After the witness and braces replays,
`nice -n 19 bun "$x/../third/cold.ts" --cross` checks the definition from
scratch and compares nine uncached results byte for byte with the originals.

### What separates the cases

* In chain, the comparison has ordinary integer truth values and
  changes the variable holding the middle operand. No integer satisfies
  both tests. A function call around the middle operand changes the answer.
* In global_chain and core_chain, check the final binding as well as
  the Boolean. The required result is false followed by 0. With the
  primitive write the source route finishes. It gives false and 3,
  as do both Verne engines. Replay and rc2 give true and 0. Changing
  the middle operand to x+0 affects only the latter two answers.
  See call_op in crates/verne/lower/specs/Lower.antt and
  expand_scalar_compare_chain in JuliaLowering/src/desugaring.jl.
* In tail_store and splat_store the digits identify the value (1), array
  (2) and index (3). The store_order rule places the value first.
* In splat_read the first expansion indexes slot 2. The second has no
  elements left. The scalar index following it keeps the write in bounds.
  Materialising the indices first makes both expansions agree.
* In selected, the first two values pass the filter. Does the body see
  the same values? The explicit loop provides one interpretation.
* In invalid_names a repeated field name is an error even when the type
  goes unused. In used_names the call needs the type to count its fields.
* Only the longer input to the length cases can overflow. The wrapper
  has at most two elements. Never allocate an array from a suspect length.

The short_ranges sample obtains the methods for zip and take from
small positive ranges only. It also probes the machine bounds themselves.
Thus the calculation of the length of a bounded zip over the whole range
of Int is left to the definition. The checked answer 0 is itself a
counterexample to counting the pairs. The count_zip witness asks for
both answers in one program. An explicit loop counts two iterations.

The scripts in witness include controls as well as reductions.
Use both the positive and negative controls when changing the lowering.
The duplicate-name example is especially useful for separating stages.
The source proof, replay and both Verne engines catch the error. The
normal Julia process drops it if the constructed type goes unused.
See the repeated-name test in test/namedtuple.jl, line 11.
