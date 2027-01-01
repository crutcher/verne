# testfiles: reading files in tests

Rattle has no `include_bytes!`, and a `rattle_test` can't declare data files. So a test reads a file
in two steps:
- **`rattle_files`** (`bazel/files.bzl`), a Bazel macro, turns files into a crate of byte constants;
- **this crate** splits the bytes into lines, words or blocks, as spans that are proved to lie in the
  text, and looks files up by path.

The files are in the build, so a test reruns when one changes, and reading them needs no IO: a test
stays total and proved.

**Use it when** a test needs data that reads better as a file than as a literal: a corpus of cases,
expected output, or inputs too long for a line of source.

**Not for** large trees of files read at run time, such as a language's whole test suite. Those need
`rattle_test` to take `data`, which it doesn't yet.

## Embedding files

In a package of its own (a crate takes its package's `proofs/` and `specs/`):

```python
load("//bazel:files.bzl", "rattle_files")

rattle_files(
    name = "lexer_corpus",
    srcs = glob(["cases/**"]),
    strip = "tests/conformance/lexer/corpus/cases/",
)
```

The crate `lexer_corpus` then has, for each file, `pub const NAME: &[u8]`, named after its path less
`strip`, in capitals, with each other character made `_` (`cases/one.txt` is `ONE_TXT`, and
`nested/odd.name-1.bin` is `NESTED_ODD_NAME_1_BIN`). `FILES` holds every `(path, bytes)` pair, in
the order given. A test names the crate in `test_deps`.

Rattle proves nothing of a constant of more than 65,536 bytes, so a file of more than 60,000 is cut after
line ends: `NAME_1`, `NAME_2` and so on, with `NAME_PARTS: &[&[u8]]` for all of them in order. `FILES` has a
pair for each part.

## Reading them

```rust
use lexer_corpus::{CASES_TXT, FILES};
use testfiles::{blocks, find, lines, words};

for (start, end) in blocks(CASES_TXT) {
    let case = &CASES_TXT[start..end];    // no bounds check to prove: the span lies in the text
    for (a, b) in lines(case) { .. }
}
let expected = find(FILES, b"expected/one.txt");
```

| Function | Gives | Contract |
|---|---|---|
| `lines(text)` | each line, without its `\n`; a last line with no `\n` counts, and an empty text has none | `specs.Spans (length text) result`, and `result ≡ specs.line_spans text` |
| `words(text)` | each run of non-space bytes (space, tab, `\r` and `\n` are space) | `specs.Spans`, and `result ≡ specs.word_spans text` |
| `blocks(text)` | each run of lines between blank lines, without the `\n` that ends its last line | `specs.Spans` |
| `find(files, path)` | the bytes of the file at `path`, or `None` | none |
| `is_space(b)` | whether `b` is a space, a tab, `\r` or `\n` | `result ≡ specs.space b` |

`specs.Spans n spans` says that each `(start, end)` has `start ≤ end ≤ n`, so slicing the text with
it is proved safe. To slice with a span taken by index (`let (a, b) = spans[1]`), add
`Rattle.testfiles.specs`' `Spans-at` to the crate's `default_tactic`: it gives that one span's bounds.

`specs.line_spans text` and `specs.word_spans text` say *which* spans `lines` and `words` give (#1944),
so a caller can prove which line or word a span is: a driver can state its whole output, one answer
for each line. Both read the text once from the left, as the code does (`lines_go`, `words_go`); the
steps of that reading are `Rattle.testfiles.specs.Steps`' lemmas, which also prove the loops.

## How it is checked

- **Proofs:** each function is total, and the three splitters are proved to give spans in the text.
- **Tests:** `crates/rattle/testfiles/tests`, with fixtures that `rattle_files` embeds
  (`crates/rattle/testfiles/tests/data`): exact spans for each splitter, a corpus read by blocks, and a file
  whose bytes are a quote, a backslash, a newline, 0 and `0xff`, embedded and read back exactly.

## Pitfalls

- **No spaces in a file's path:** they split the generator's arguments.
- **`rattle_files` needs a package of its own.**
- **Big files make big crates.** Each file is a byte literal in generated source, which every build of
  a test that names it compiles.
