# tests/conformance: Verne against the reference Julia

Julia sources and programs, each beside what the reference Julia gives for it, so the tests
themselves need no Julia. The reference is rc2 (`tools/reference_julia`); other profiles' expectations
sit beside the reference's as `X.out@PROFILE` ([profiles/](profiles/README.md)). The folders' file
groups (`lex_corpus`, `parse_corpus`, `run_corpus`, …) are in `BUILD.bazel`.

## The data, by stage

| Folder | What it holds | Checked by |
|---|---|---|
| `lex/` | Sources (`X.jl`) with their tokens as JuliaSyntax's `Tokenize` cuts them (`X.tokens`) | [lexer/](lexer/README.md)'s `check` |
| `parse/` | Parse tests by group (`definitions`, `errors`, `expressions`, `statements`, …): `X.jl`, its tree in the `.tree` form, and some an `X.green` | `parser/check` ([its README](parser/check/README.md)) and [treeform/](treeform/README.md) |
| `parser/` | The parse tests' two known-difference lists (`known_differences.txt`, `green_known_differences.txt`), each path with its cause, and `check/`, the parser's conformance test package | Bazel |
| `run/` | Programs (`X.jl`) with the output the reference Julia gives (`X.out`) | [run_check/](run_check/README.md) |
| [multi/](multi/README.md) | Programs of more than one file, run through `include` | run_check |
| [reports/](reports/README.md) | Programs whose error output must match Julia's | run_check |
| [broken_pipe/](broken_pipe/README.md) | Programs whose writes fail, and the errors Julia reports for them | run_check |
| [syntax_errors/](syntax_errors/README.md) | Programs that end in a syntax error, and what Julia writes for each | run_check |
| [unsupported/](unsupported/README.md) | Programs Verne must refuse, not answer, until it supports them | run_check |
| [julia_tests/](julia_tests/README.md) | Julia's own tests, taken apart into small conformance programs | run_check |
| [subtype/](subtype/README.md) | `<:` cases with type variables, and Verne's answers today | `regenerate.sh`, against its `record.txt` |
| [fixed/](fixed/README.md) | Inputs where Verne's lexer fixes a Julia bug, and the tokens it gives instead | [lexer/](lexer/README.md)'s `check`, in the lex corpus |

## The checks and the tools

| Path | What it is |
|---|---|
| [lexer/](lexer/README.md) | `lex_unproved`, the proved lexer as a program, and `check/`, the lexer's conformance test package; `julia_names.py`, Julia's kind and head names, for `crates/verne/syntax/matchers/names.py` |
| [run_check/](run_check/README.md) | `run_conformance`: every program above run by each evaluator and compared with Julia's output |
| [treeform/](treeform/README.md) | The parse corpus's trees, read and written back by a proved reader |
| `corpus/` | The corpora as crates of byte constants, for the test packages above (`rattle_files`); and the conformance corpus's packages outside Julia's tree (#4082): `package_roots.tsv`, the roots and their sets, and `packages.tsv`, their closure pinned (`tools/typescript/src/corpus_packages.ts`) |
| [tools/](tools/README.md) | The Julia scripts that write the expected tokens, trees and green trees |
| [profiles/](profiles/README.md) | The Julias an expectation can be written for, and the files that differ by profile |
| `regenerate.sh` | Rewrites the expectations from the reference Julia (`--profile P` for another profile's) |
| `compare_defaults.txt` | Each folder's comparison modes for programs with no `# compare:` header (#1535; [fidelity.md](../../docs/design/fidelity.md), "Comparing output") |
| `profile_differences.txt` | Known differences between Julia's expectation and Verne's answer that no tolerance absorbs, each with its reason (#1634, ADR 0008) |
| `compare_cases.txt`, `rename_cases.txt` | Cases of the float relation and of the renaming modes, run by both implementations: `tools/typescript/src/compare.ts` and run_check's `compare.rt` |
| `structure_cases.txt` | The `structure` relation's value lines (#1537), read by the harness's reader and by Julia's `Meta.parse` (`compare.ts structure-check`) |
