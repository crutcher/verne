# corpus: one runner for conformance corpora

A conformance corpus is a set of source files, each beside what it should give: `x.jl` and
`x.tokens` for the lexer, `x.jl` and `x.tree` for the parser. `corpus::run` checks every pair with a
`Checker`, treats a listed set of known differences as cases that must still differ, and prints a
summary. The files come from [`rattle_files`](../testfiles/README.md), so a test is an ordinary
`rattle_test`, and changing a corpus file reruns it.

**Use it when** a program is checked against a reference implementation on files: each input beside
the output the reference gave for it, such as a lexer's tokens or a parser's tree.

**Not for** generated cases (that is `check`, or a differential test against the reference itself).

## Using it

```rust
use corpus::{run, Checker};

struct Lexes;
impl Checker for Lexes {
    /// Whether `source` gives `expected`; on a difference, say where in `why`.
    fn agrees(&self, path: &[u8], source: &[u8], expected: &[u8], why: &mut Text) -> bool { .. }
}

run(b"lexer", FILES, b".jl", b".tokens", KNOWN_TXT, &Lexes, &mut recorder);
```

`tests/conformance/lexer/check` and `tests/conformance/parser/check` are whole examples (the parser's
with known differences): the corpus crate is made by
`tests/conformance/corpus`'s `rattle_files`, and the checker compares token lists.

## Semantics

- **Pairs.** Each file whose path ends `source_end` is a source, and its expected file is the same
  path ending `expected_end` instead. A source with no expected file is a failure. For a file that only some sources have, key the run by it: give its ending as `source_end`, and swap the arguments in the checker (`tests/conformance/parser/check`'s `.green` run, #755).
- **Known differences.** `known` is a text of paths, one a line; what follows a `#` is a comment, and
  blank lines are skipped (`listed`). A listed source must differ, and fails if it agrees, so the list
  stays true; a listed path that is no file of the corpus fails too. Every other source must agree.
- **Reports.** A failure prints the source's path and what the checker wrote into `why`, through the
  `Recorder`. At the end, a summary: `NAME: N agree, and K differ as known`.

| Item | What it does |
|---|---|
| `Checker::agrees(path, source, expected, why)` | Your comparison; `path` is the source's, as `FILES` names it, for a checker whose rule depends on the file (`tests/conformance/run_check` reads its folder's comparison modes by it). |
| `run(name, files, source_end, expected_end, known, checker, recorder)` | Checks the corpus. `#[partial]`, since it prints. |
| `run_part(name, files, source_end, expected_end, known, checker, recorder, part, parts)` | `run` on one part (#3230): the sources whose order among the sources is `part` modulo `parts` (`in_part`), each still checked against its expected file and the whole known list; a stale listed path is part 0's alone. A corpus too slow for one test is checked by `parts` tests, one per part, each under the harness's limit. |
| `listed(text)` | The paths a known-differences text lists. |
| `ends_with(text, end)`, `with_end(path, from, to)` | The path helpers `run` uses. |

## How it is checked

- **Tests** (`src/tests.rt`, #1189): `ends_with`, `with_end`, `in_part` and `listed`'s format; `run_part`'s parts (#3230); and `run` on small
  corpora in memory: agreeing pairs pass, an unlisted difference fails, a listed pair that agrees
  fails, a listed path that is no source fails, and a source with no expected file fails.
- **Proofs:** the crate is `#![total]` and `#![never_panics]`, each loop with a measure; the runner is
  proved to slice only within its texts (through `testfiles`' spans).
- **Tests:** the lexer's and parser's conformance (`//tests/conformance/lexer/check:lex_test`,
  `//tests/conformance/parser/check:parse_test`) run through it. A changed `.tokens` file was seen to
  fail with the file, the token, the byte and both windows; a known difference taken off the list
  failed as "differs", and a listed path with no file as "no such file".

## Pitfalls

- **A checker that slices spans taken by index** needs `testfiles`' `Spans-at` in its crate's
  `default_tactic`, as the lexer's does.
