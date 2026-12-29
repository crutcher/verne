# testfiles: proof ledger

What `testfiles` claims, and how each claim stands (#369; the format is `tools/typescript/src/proof_ledger.ts`'s).

| Id | Claim | Status | Rests on |
|---|---|---|---|
| `testfiles.files` | files are found by path, and split into lines, words and blocks | checked: `runs_as_julia_part_1` and `runs_as_julia_part_2` | |
| `testfiles.marks` | every function ends and never panics, but those that state an exemption with its reason (`#[partial]` for a printer or a test, `panics_only_if` for an abort by design); a caller's proof uses both | proved: `marks` | |
| `testfiles.lines` | `lines` gives the text's lines, `specs.line_spans`: a span for each `\n` (the line before it), and one for a last line with no `\n` if it isn't empty (#1944) | proved: `lines` | |
| `testfiles.words` | `words` gives the text's words, `specs.word_spans`: a span for each run of bytes that aren't white space (#1944) | proved: `words` | `testfiles.is_space` |
| `testfiles.is_space` | `is_space` is `specs.space`: a space, a tab, `\r` or `\n` | proved: `is_space` | |
