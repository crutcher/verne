# BigInt's decimal parse corpus

[Case 0008](../../../variants/0008-bigint-second-sign.md) allows one sign before a number
and forbids whitespace between digits. The sign panel in [parse.tsv](parse.tsv) lists
all 70 combinations of a prefix of zero, one or two ASCII signs and one decimal digit,
including zero. The space panel lists 15 examples with contiguous digits, spaces and
other whitespace between digits, or a space between two signs.

Each row gives the panel, the text as a JSON string, the grammar's answer and plain
Julia 1.14.0-rc2's answer. A successful answer is a decimal integer. `nothing` means
rejection, and `same` repeats the grammar answer for plain Julia. Plain rc2 differs on
all ten `+-` and ten `--` inputs, including `+-0` and `--0`, and on eleven space inputs.
The repaired Julia and both Verne paths must agree with the grammar on all rows.

Set `JULIA` and `PATCHED_JULIA` to the two Julia executables. Run the commands below
from the repository root to build the driver and CLI and check all four paths.

```sh
bazel build //tests/drivers/bigint:bigint_driver //crates/verne/cli/verne
bun tools/typescript/src/bigint_parse_check.ts \
  --plain "$JULIA" --patched "$PATCHED_JULIA" \
  --driver bazel-bin/tests/drivers/bigint/bigint_driver \
  --verne bazel-bin/crates/verne/cli/verne/verne
```

The checker runs the selected executables. It compares each answer in input order,
prints the names of inputs that differ from the grammar, and exits 1 if any answer
differs from its recorded expectation. The Julia runs use the reference flags, one
thread and the memory cap. The driver calls `BigInt::from_text` with base 10. The CLI
runs `tryparse(BigInt, text)` with each evaluator. Full presubmit checks plain Julia,
the driver and the CLI. Pass a repaired executable explicitly to check the fork.

This corpus covers decimal signs and internal whitespace. Bases, prefixes, outer
whitespace and general integer parsing have separate tests.
