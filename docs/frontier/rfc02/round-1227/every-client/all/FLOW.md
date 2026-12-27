# Conditionals and a complete check for a proposed rewrite

Use the [same prerequisites](README.md) as for the linear proof. Run
these commands from the repository root. The first regenerates the
library and checks both rounds without the AnTT cache. The second
evaluates a small diagnostic and can use the cache. Either accepts the
absolute image directory printed by a previous run as its last argument.

```sh
nice -n 19 bash docs/frontier/rfc02/round-1227/every-client/all/check.sh
nice -n 19 bash docs/frontier/rfc02/round-1227/every-client/all/check.sh --example
```

## What to put into the checker

[Flow.Block](Flow.antt#L15) builds a finite program on one Int64 slot.
Start at any word below 2^64. Return the slot at the end. Use the bit
pattern of an Int64 for each literal. Negative one is 2^64 − 1.

| Block | Execution |
| --- | --- |
| `pass` | Fall through |
| `act a p` | Execute operation `a`, then block `p` |
| `test n p q r` | If `x === n`, run `p`, else run `q`. Continue with `r` |

The operations from [Client](Client.antt) are `bump` for `x = pick(x)`,
`reset b` for `x = pick(b)` with a Boolean literal, `add n` for
`x = x + n`, and `say` for `println(x)`. Addition wraps. The raw
constructors accept natural numbers. Tests use exact equality, so a
test literal above the largest word never matches a word.

The following are functions in AnTT. Evaluate an application with
`antt nf` as in [check.sh](check.sh). The diagnostic uses
[Example.inspect](Example.antt). Its components should read as follows.

| Computation | Result |
| --- | --- |
| Structural maximum of print sites along a path | 2 |
| [Reachable.accepts](Reachable.antt) on the original | true |
| [Equivalent.inputs](Equivalent.antt) for both blocks | 0, 1, −1, −1, −1 as words |
| [Audit.audit](Audit.antt) on the proposed rewrite | none |
| The same audit comparing addition of 99 with the fallback | some (1, 1) |

The original prints before incrementing precisely when the slot holds
−1. The next test sees zero precisely then. The replacement folds the
second test into the first. All three exceptional literals pull back
to −1. The list keeps duplicates. The final comparison shows why testing
only at zero would be inadequate. The pair in the answer is the
zero-based sample position followed by the offending word.

## What the theorems cover

* [Branches.program](Branches.antt#L96) uses a structural print bound.
  It adds the count in the continuation to the larger arm count.
  [Reachable.program](Reachable.antt#L30) admits exactly the blocks
  with at most one print for each possible input. Both imply
  [Agrees](Branches.antt#L66), including actual translation, normal
  return, exact event lists, byte equality and unchanged foreign state.
* [Paths](Paths.antt) records each guard literal and decision along
  with the executed operations. Erasing the guards gives the plan used
  for the two execution proofs. [Cover.check](Cover.antt#L142) asks if
  a Boolean property holds on every such trace. This proof uses the
  fact that equality with a literal isolates at most one word.
* [Equivalent.check](Equivalent.antt#L49) decides equality of the
  returned word and printed word list for every input, even for many
  prints. It compares the simple word computations. It does not run
  Julia on a sample and generalize from the bytes.
* [Shift](Shift.antt) compares three executions of a fixed operation
  list. For each output position, either all three values coincide or
  their pairwise differences modulo 2^64 match the input differences.
  This property survives a reset in the constant case and a wrapping
  addition in either case. Thus equality of corresponding results on
  two distinct inputs forces equality on the third.
* [Audit.replacement](Audit.antt#L58) transfers a successful joint
  check to [Rewrite.Safe](Rewrite.antt#L37). The original and replacement
  can have different control flow, method choices and fuel bounds.
  Both are translated and executed with their own budgets. The equality
  compares the observations of each specification across the rewrite,
  and stdout bytes across specifications. On failure [Audit.witness](Audit.antt#L65)
  gives a valid input with either excess prints in the original or
  unequal client results. Excess prints can occur even for an identity
  rewrite. This case signals the limit of the execution theorem.

## The join in the actual code

[Flow.emit](Flow.antt#L71) generates a single flat thunk. The comparison
calls `Core.:(===)`. A `gotoifnot` reads its SSA result. A `goto` after
the true arm jumps over the false arm. Both share one copy of the code
that follows. Cursor positions count from zero. Program counters and
SSA references count from one. [Translation](translation.inc) traverses
the earlier translator's real offset table forward, then carries the
translated suffix and label equations back through each branch.

[Link](Link.antt) takes a rule for each instruction and a price for each
operation. The evaluator and the definition instantiate the same induction.
For the evaluator, [EvalFlow](EvalFlow.antt) allows either type store,
an arbitrary prior trace and arbitrary SSA contents of the right length.
For the definition, [DefFlow](DefFlow.antt) requires a print certificate
and its move bound for the remaining output words from the incoming heap.
[Every.certificate](Every.antt) supplies both on the selected path. A
guard costs two steps, plus one jump on the true arm. The budgets use
the larger alternative and include the continuation once.

## Limits

The proof starts at the generated lowered thunk. It does not check a
source parser, recover blocks from arbitrary IR or validate the export,
generated type declarations or executable. The environment is the
[first round's](README.md), including its fixed overloads, the wider
Base image, one thread and a host accepting writes in full. The proof
has no loops, nested user calls or method installations. The definition's
own library code still calls other methods. The number of sample entries
is linear in the number of tests. Building those entries and evaluating
all the paths may take more than linear time.
