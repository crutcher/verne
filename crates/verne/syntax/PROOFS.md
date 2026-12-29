# syntax: proof ledger

What `syntax` claims, and how each claim stands (#369; the format is `tools/typescript/src/proof_ledger.ts`'s).

| Id | Claim | Status | Rests on |
|---|---|---|---|
| `syntax.parse_all` | `parse_all` is the spec's `parse_all`, following JuliaSyntax with the manual's indentation rule (#3040) | proved: `parse_all` | `lexer.tokenize` |
| `syntax.parse_validated` | `parse_validated` is the spec's parse and `validate`; a parse that reaches its end (`parse_ends`) is one tree over the whole source (`ends`, #702) | proved: `parse_validated` | `syntax.parse_all`, `syntax.tree-well_formed`, `lexer.no_end`, `lexer.lossless` |
| `syntax.try_parse_validated` | `try_parse_validated` is `parse_validated` for a source of any length: none from 2^60 bytes on, and otherwise its result, leaves and `ends` (#1209) | proved: `try_parse_validated` | `syntax.parse_validated` |
| `syntax.has_error` | `has_error` is `v.has_error`: whether a diagnostic is an error, not a warning (#1209) | proved: `has_error` | |
| `syntax.well_formed` | the checker `well_formed` is the spec's `well_formed` | proved: `well_formed` | |
| `syntax.tree-well_formed` | every parse's nodes are whole trees (`whole`); a parse whose last node is over all the others is one tree over the tokens' bytes (`one`), which `lexer.lossless` makes the source's; and a parse that reaches its end within its depth and steps (`parse_ends`), over tokens none of which is `EndMarker` (`no_end`), has such a last node (`ends`, #633) | proved: `parse_all` | `lexer.lossless`, `syntax.forest`, `syntax.good_marks` |
| `syntax.good_marks` | a leaf keeps every good mark good, and `emit` at a good mark keeps every good mark at or below it good: what follows them stays whole trees (`lemmas/Marks.antt`, with `steal-keeps`); every parser function keeps the marks it was given good, and emits only at good marks | proved: `good-emit` | `syntax.forest` |
| `syntax.forest` | reading nodes into trees: in two parts, on a deeper stack left alone, with sizes and spans that add up, and a forest taken off exactly by its size and span (`lemmas/Tree.antt`) | proved: `trees-base` | |
| `syntax.aligned` | the checker `aligned` is the spec's `aligned`: a parse's leaves follow its tokens (#634) | proved: `aligned` | |
| `syntax.aligned-checked` | the parses of the difftest's texts have leaves that follow their tokens; a planted kind bug (`take` keeping the remapped kind) gave 577 differences in 3,000 cases, where `wellformed` saw none | checked: `difftest syntax aligned` | `syntax.aligned` |
| `syntax.aligned-proved` | for tokens that each have bytes, `parse_all`'s leaves follow them (the spec's `aligned`): every token is a run of leaves, two glued tokens one leaf, and empty leaves anywhere (#634, #21's second claim) | proved: `parse_all` | `syntax.aligned` |
| `syntax.aligned-lexed` | the lexer's tokens each have bytes, so `parse_all` of them has leaves that follow them (#931) | proved: `lex-positive` | `syntax.aligned-proved`, `lexer.tokenize` |
| `syntax.tree-checked` | the parses of the difftest's texts are well formed | checked: `difftest syntax wellformed` | `syntax.well_formed` |
| `syntax.julia` | the spec's parse is JuliaSyntax's green tree, except for indentation on blank lines (#3040), and its diagnostics Julia's | checked: `parses_as_julia` on the conformance corpus, and `difftest syntax validate` | `lexer.julia` |
| `syntax.has-indent` | `has_indent` tests whether a chunk starts with the entire common prefix of spaces and tabs (#3040) | proved: `has_indent` | |
| `syntax.depth-monotone` | a parse that never reaches its nesting limit (`settled`) is the same at every larger limit, so a larger profile only turns "nested too deeply" into a parse (RFC 12; `lemmas/Depth.antt`) | proved: `parse_all-monotone` | |
| `syntax.unescape-raw` | `unescape_raw` is JuliaSyntax's `unescape_raw_string` (`v.unescape_raw_range`): only backslashes before the delimiter or the end are escapes, each pair one; `\r` and `\r\n` are `\n` | proved: `unescape_raw` | |
| `syntax.string-value` | `string_value` is `parse_julia_literal`'s `String` and `CmdString` branch (`v.string_value`): a raw chunk by `unescape_raw` with its delimiter (a backtick for a command), another by `unescape`, none for a bad escape (#70) | proved: `string_value` | `syntax.unescape-raw` |
| `syntax.escape-char` | `push_escaped_char` appends one character as Julia's `escape_string(io, s, ('"', '$'))` writes it (`v.escape_char`), and takes the bytes `utf8::decode` gives it (#1581: cli's `StringIndexError` text); `unicode::escape`'s, kept here for its callers until they call `unicode` (#1770) | proved: `push_escaped_char` | |
| `syntax.hex-digits` | `hex_digits` reads up to `m` hex digits after a place, before an end, as a literal's `\x`, `\u` and `\U` escapes do (`v.hex_digits`): their value, below `16 ^ m`, the place of the last, and one more than their count (public for eval's `unescape_string`, #2120) | proved: `hex_digits` | |
| `syntax.oct-digits` | `oct_digits` reads up to `m` more octal digits after a place and a first digit's value, as a literal's octal escape does (`v.oct_digits`): their value, below `8 ^ (m + 1)`, and the place of the last (public for eval's `unescape_string`, #2120) | proved: `oct_digits` | |
| `syntax.c-escape` | `c_escape` is the byte of a literal's one-letter escape `\c`, or none (`v.c_escape`; public for eval's `unescape_string`, #2120) | proved: `c_escape` | |
| `syntax.char-value` | `char_value` is `parse_julia_literal`'s `Char` branch (`v.char_value`): the escapes decoded, then read as one `Char` (`read_char` is how many bytes `read(io, Char)` takes), its bytes left-aligned in 32 bits; none for a bad escape, no bytes, or more than one character (#70) | proved: `char_value` | |
| `syntax.string-value-julia` | the spec of a string chunk's value agrees with Julia 1.14.0-rc1's `parse_julia_literal`, raw and not (the ops `rawstr`, `rawcmd` too) | checked: `difftest syntax strlit` | `syntax.string-value` |
| `syntax.char-value-julia` | the spec of a character literal's value agrees with Julia 1.14.0-rc1's `parse_julia_literal` | checked: `difftest syntax charlit` | `syntax.char-value` |
| `syntax.marks` | every function ends and never panics, with no exemption; a caller's proof uses both | proved: `marks` | |
