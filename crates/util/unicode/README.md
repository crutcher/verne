# unicode: Julia's Unicode tables, and one proved lookup for all of them

Julia's character properties, generated from the reference Julia (1.14.0-rc2: utf8proc 2.12.0, Unicode
18.0.0) by `tools/julia/unicode_tables.jl`, each as a run table: the first code point of each run, rising
from 0, and the run's value. `lookup` finds a code point's run by binary search, and is proved once, for
any sorted table, to give what a linear scan of the runs gives (`specs.Runs.run_value`). Each table then
proves that it is sorted by computation, at the call. It came out of RFC 09 (#924, draft PR #1065, by
napes; [ADR 0009](../../../adr/0009-foreign-surface/README.md) makes this crate the home of every Unicode table): the first table was `isprint`'s, moved out of `lexer` so that `syntax`'s `repr` and, later, `base`'s don't
depend on the lexer for it; since #1758 `is_print` reads the category table instead, as Julia defines it. A util crate may not depend on `verne/`, so it owns its linear spec. The
second is the grapheme cluster break properties (#42), with Julia's `isgraphemebreak!` on top: utf8proc's
stateful machine, step for step, proved to break where UAX #29's rules do. The third piece is no table:
JuliaSyntax's `update_bidi_state` (#43), the count of bidirectional embeddings and isolates that the lexer
checks in string chunks and block comments. The fourth is the general category (#1453), as Julia's
`category_code`, with the classes Julia defines on it: `isspace`, `isletter`, `isnumeric`, `ispunct`
and `isassigned`. The fifth is `textwidth` (#1453), the columns a character takes, which error
underlines and `show`'s alignment need; the lexer's widths and `isspace` read it and `is_space` (#1758),
in place of tables of their own. The sixth is case (#2000): `uppercase`, `lowercase`, `titlecase`,
`isuppercase` and `islowercase`, as one table of kinds. The last are no properties but what reads them: Julia's `Char` word
(`chars`, #1770), one home for the word of some bytes, its bytes, UTF-8, `Char(u)` and `codepoint`,
which four crates each defined with specs of their own, now proved to agree; and Julia's `repr` of a
`Char` and `escape_string` (`escape`, #1770), moved out of `syntax`'s error messages so that `eval`,
`cli` and `base` can write a character as Julia shows it without depending on the parser.

**Use it when** you need one of Julia's Unicode properties of a code point (`is_print`, the general
category, `isspace` and the classes on the category, `textwidth`, case, the grapheme properties), or Julia's grapheme cluster breaks (`grapheme::is_break`), as `graphemes`, `length` of
them, `titlecase` and JuliaSyntax's `lex_identifier` use them. `eval` reads the general category for its builtins `isspace`, `isprint`, `isletter`,
`isnumeric` and `ispunct` of a `Char`, and the width for `textwidth` (#1757). The lexer's identifiers go through
clusters by it (`lexer::scan::identifier_rest`, #42). Or when you need to know whether a text's
bidirectional formatting balances as Julia's lexer counts it (`bidi`, #43). Or when you need a
`Char`'s word, bytes or code point (`chars`), or write a character or a string as Julia's `show` and
`repr` do (`escape`).
**Not for** the lexer's own classes (identifier and operator characters, widths), which are still
`lexer`'s `unicode` module, nor for decoding UTF-8, which is [`utf8`](../utf8).

## What it offers

| Item | Contract in words |
|---|---|
| `lookup(p, starts, values)` | Requires `starts` rising (`runs.sorted`), starting at 0, and a value for each; gives the value of the last run whose start is at most `p` (`runs.run_value p 0 starts values`). |
| `print::is_print(p)` | Julia's `isprint` of code point `p` (`specs.Print.is_print`): its category is from Lu to Zs (`code_in 1 23`), Julia's definition, on every code point, ASCII and surrogates included. No table of its own since #1758. |
| `category::STARTS`, `VALUES` (generated) | The general category as runs: 4,203 of them over 0 to 0x1fffff, the code points of Julia's `Char`s that aren't malformed, each value utf8proc's `UTF8PROC_CATEGORY_*` (Cn 0 to Co 29, the list in the file's header), and 30 past U+10FFFF. |
| `category::code(p)` | Julia's `category_code` of the code point `p` (`specs.Category.code`), on every `u32`: 30 past U+10FFFF, as Julia's `category_code` on an integer. |
| `classes::is_space(p)` | Julia's `isspace` (`specs.Classes.is_space`): ' ', '\t' to '\r', U+0085, and from U+00A0 the categories Zs, Zl and Zp (Zl and Zp new in 1.14), which is Unicode's `White_Space`. |
| `classes::is_letter`, `is_numeric`, `is_punct`, `is_assigned` | Julia's `isletter` (Lu to Lo), `isnumeric` (Nd to No), `ispunct` (Pc to Po) and `Base.Unicode.isassigned` (Cn excluded, to Co), each `specs.Classes`' transcription of Julia's definition on `category_code`. |
| `width::STARTS`, `VALUES` (generated) | `textwidth` as runs: 958 of them over 0 to 0x1fffff, each value 0, 1 or 2 columns. |
| `width::textwidth(p)` | Julia's `textwidth` of the `Char` whose code point is `p` (`specs.Width.textwidth`), ASCII's fast path included (a control character 0, the rest 1); 1 past U+10FFFF, as Julia has it to 0x1fffff, and on to every `u32`. A string's width is the sum over its characters, as Julia's `textwidth(s)`; a malformed `Char` is 1 wide in Julia, and has no code point here. |
| `case_table::STARTS`, `VALUES`, `UPPER`, `LOWER`, `TITLE`, `IS_UPPER`, `IS_LOWER` (generated) | Case as runs (#2000): 1,754 of them over 0 to 0x1fffff, each value a kind, an index into the five tables of 193 kinds: what `uppercase`, `lowercase` and `titlecase` add to the code point, as a 32-bit word (`4294967264` is -32), and `isuppercase` and `islowercase`, 1 or 0. Kind 0 maps a code point to itself and is neither. One table, not five: the five answers change together, and their runs are 1,754 where each alone has about 1,350. |
| `case_table::kind(p)` | Code point `p`'s case kind (`specs.CaseTable.kind`). |
| `case::to_upper(p)`, `to_lower`, `to_title` | Julia's `uppercase`, `lowercase` and `titlecase` of the `Char` whose code point is `p`, as a code point (`specs.Case`): `p` plus its kind's entry, modulo 2^32. Julia's ASCII fast path agrees with utf8proc's tables, which the generator reads through Julia's own functions. A surrogate and every code point past U+10FFFF map to themselves. |
| `case::is_upper(p)`, `is_lower` | Julia's `isuppercase` and `islowercase` (`specs.Case`): utf8proc's `isupper` and `islower`, Unicode's `Uppercase` and `Lowercase` properties, not the category: `ª` (Lo) is lower case, `Ⅰ` (Nl) upper, and the titlecase digraph `ǅ` neither. |
| `grapheme_table::STARTS`, `VALUES` (generated) | The grapheme cluster break properties as runs: 2,168 of them, each value a byte, utf8proc's boundclass below 64 and Indic_Conjunct_Break times 64 (the list is in the file's header). |
| `grapheme_table::property(p)` | Code point `p`'s properties byte (`specs.GraphemeTable.property`); past U+10FFFF, Other, as utf8proc has it. |
| `grapheme::is_break(state, c1, c2)` | Julia's `isgraphemebreak!(state, c1, c2)` on code points: whether a cluster breaks between `c1` and `c2`, with `state` moved on (`specs.Grapheme.step_break`, `step_state` of the two properties). Start a text at state 0 and call it on each pair in order; the state is utf8proc's own, so a state Julia gives works here. |
| `grapheme::step(state, l, t)` | The same on two properties bytes: utf8proc's `grapheme_break_stateful` body. |
| `grapheme::simple(l, t)`, `next_bc(sb, tb)` | utf8proc's `grapheme_break_simple`, and the boundclass the state keeps (`specs.Grapheme.simple`, `next_bc`). |
| `specs.Grapheme` | The machine (`step_break`, `step_state`, `run` along a text), and UAX #29's rules (`rules`, `rule`, `along`), each looking back over the text before. |
| `bidi::Nesting`, `bidi::start()` | Julia's bidi state: the counts of embeddings and isolates open, each a 64-bit word that wraps as Julia's `Int` (`specs.Bidi.start` is `(0, 0)`). |
| `bidi::step(n, p)` | JuliaSyntax's `update_bidi_state(n, p)` (`specs.Bidi.step`): a line feed starts over; LRE, RLE, LRO, RLO (U+202A, B, D, E) count an embedding up and PDF (U+202C) down; LRI, RLI, FSI (U+2066 to U+2068) count an isolate up and PDI (U+2069) down. |
| `bidi::balanced(n)` | Whether both counts are 0, Julia's `state == init_bidi_state` (`specs.Bidi.balanced`). `specs.Bidi.along` is the state after a list of code points. |
| `chars::word(bs)` | Julia's `Char` of the bytes that start `bs` (`specs.Chars.word`), as `read(io, Char)` builds it: the first four, left-aligned in a `u32`, a missing one 0. Invalid and overlong characters keep their bytes. |
| `chars::push_bytes(out, c)` | The bytes of the word `c` onto `out` (`specs.Chars.word_bytes`): Julia's `codeunits(c)`, the top byte and each next one while a lower byte is set. |
| `chars::push_utf8(out, p)` | The UTF-8 bytes of a code point below 2^21 onto `out` (`specs.Chars.encode`), surrogates and code points past U+10FFFF too, as `Char(u)` encodes them. |
| `chars::of_point(u)` | Julia's `Char(u::UInt32)` (`specs.Chars.of_point`): the word, or none from 0x200000 (Julia's `CodePointError`). |
| `chars::codepoint(c)` | Julia's `codepoint(c)` (`specs.Chars.codepoint`): an overlong character's code point too, or none for a malformed one (Julia's `InvalidCharError`). |
| `chars::malformed(u)` | Julia's `ismalformed(c)` of the `Char` whose word is `u` (`specs.Chars.malformed`): a lone continuation byte as the lead, more bytes than the lead says, or a byte after it that isn't a continuation byte. |
| `specs.Lemmas.Chars` | They agree: `of_point-encode`, `word_bytes-encode`, `codepoint-encode` (below 2^21, `Char(u)` is the word of `u`'s UTF-8, whose bytes are those and whose code point is `u`), `word-word_bytes` (a word is the word of its bytes) and `decode-encode` (a valid character as `utf8::decode` reads it is the UTF-8 of its code point). |
| `escape::repr_word(c)` | Julia's `repr` of the `Char` whose word is `c` (`specs.Escape.repr_word`): `repr_char` of its bytes. What `base` and `eval` need to show a `Char`. |
| `escape::repr_char(text)` | Julia's `repr` of the `Char` whose bytes start `text` (`specs.Escape.repr_char`), quotes included, or nothing for no bytes: a printable one as it is, `\n` and the other named escapes, any other valid one, a surrogate or one past U+10FFFF as `\x`, `\u` or `\U` and its code point, and a malformed or overlong one as `\x` and each byte. |
| `escape::push_hex_escapes(out, bytes)` | Each byte as `\x` and two hexadecimal digits, after what `out` holds (`specs.Escape.hex_escapes`): Julia's `show_invalid` of a `Char`'s bytes, between its quotes. `eval` shows a malformed `Char` by it, whose word may hold more bytes than `repr_char` reads (`typemax(Char)`, #2605). |
| `escape::repr_invalid(bytes)` | Julia's `repr` of a string with these bytes, valid or not (`specs.Escape.repr_invalid`): each character as `push_escaped_char` writes it, between `"`. |
| `escape::push_escaped_char(out, bytes, i)` | One character at `i` as Julia's `escape_string(io, s, ('"', '$'))` writes it, onto `out` (`specs.Escape.escape_char`), and how many bytes it took (`utf8::decode`'s width). A NUL before an octal digit is `\x00`, and `\u`/`\U` write all their digits only before a hexadecimal one. |
| `specs.Lemmas.Grapheme` | `breaks-are-rules`: on every text of code points, `run` from state 0 over the table's properties is `along`: the machine breaks exactly where the rules do. `run-is-along` is the same for any text whose properties `fit`. |
| `specs.Lemmas.Width` | `textwidth-le`: every code point is at most 2 columns wide, from `table-le` (every value of the width table is, by computation) and `run_value-le` (a lookup gives the default or a value). The lexer's `char_width-le` and its tactic use it (#1758). |

## How it is checked

- **Tests** (`src/tests.rt`, #1189, run by `unicode_test`): `known_values` checks `is_print` on known
  values of rc1's `isprint` (ASCII, a letter and an arrow that print, an unassigned code point, a
  format character, a surrogate and U+10FFFF), and `lookup_finds_each_run` checks `lookup` at each
  start of a small table, the code point before it, and past the last.
- **Tests, escape** (#1770): `escape_known_values` checks `repr_char` and `repr_invalid` on rc1's
  answers: printable, named, a code point by `\x`, `\u` and `\U`, a surrogate, an overlong NUL, a bad
  byte, a NUL before a digit, `$` and `"`, and the digits `\u` and `\U` write before a hexadecimal digit
  and before another letter. Syntax's difftest (`reprchar`, `reprinvalid`) draws many more against Julia.
- **Tests, chars** (#1770): `char_known_values` checks `of_point`, `push_bytes`, `push_utf8`, `word`,
  `codepoint` and `repr_word` on rc1's answers: one character of each width, a surrogate, 0x1fffff and
  0x200000, `'\0'`, an overlong NUL (code point 0) and three malformed words (a lone continuation, a
  lead alone, 0xf8).
- **Tests, category** (#1453): `category_known_values` checks `code` on one code point of each of the
  30 categories, and on U+0378 and U+10FFFF (Cn), U+110000, U+1FFFFF and 2^32 - 1 (30);
  `classes_known_values` checks `is_space` on ASCII's six, U+0085, U+00A0, U+2028 and U+2029 (new in
  1.14), U+1680, U+202F and U+3000, and not on U+000E, U+001F, U+180E, U+200B, U+FEFF and `a`; and the
  other classes on a few each. The values are rc1's.
- **Tests, width** (#1453): `width_known_values` checks `textwidth` on ASCII (a tab, a line feed and DEL
  0, the rest 1), zero-width marks, format characters, U+2028 and a surrogate, two-wide Hangul, kana,
  U+3000, a fullwidth letter and an emoji, and U+00AD, private use, unassigned, U+10FFFF and past it (1).
- **Tests, case** (#2000): `case_known_values` checks the five answers on rc1's for ASCII's `A`, `a`,
  `z` and `[`, `µ`, `ª`, `ß`, `ÿ`, Turkish `İ` and `ı`, the digraphs `Ǆ`, `ǅ` and `ǆ`, final sigma,
  Cherokee (its lower case far above it), Roman numeral one and `Ⓐ` (upper case by property), `ẞ`,
  `ﬀ`, Deseret and Adlam above the BMP, a surrogate, U+10FFFF, U+110000 and 0x1fffff.
- **Tests, graphemes** (#42): `grapheme_known_values` checks the properties and breaks on known
  values (CR LF, a combining accent, an emoji modifier, three Regional_Indicators, a ZWJ family and a
  ZWJ after a letter, KA virama SSA and a virama with no consonant before it, Hangul L, LV and T);
  `grapheme_steps` checks `is_break` on every step that Julia's machine takes from every state it can
  reach (24 and 0), on one code point of each of the table's 19 values: the break and the state left;
  `grapheme_texts` runs it along 1,000 texts of 2 to 12 code points against Julia's breaks and final
  state. The samples are Julia's answers, written by the generator (`src/grapheme_samples.rt`).
- **Tests, bidi** (#43): `bidi_known_values` checks each of the nine characters, a PDF before an LRE
  (balanced: the order isn't checked), a lone PDF and PDI (-1, as the word 2^64 - 1), the two counts
  apart, a line feed (starts over) and a CR (doesn't), and the code points beside the nine; `bidi_texts`
  runs `step` along 500 texts of 1 to 16 code points against Julia's `update_bidi_state`: both counts
  and `balanced` at the end. The samples are Julia's answers, written by the generator
  (`src/bidi_samples.rt`).
- **Proofs:** `bazel build //crates/util/unicode` proves `lookup` against `run_value` for any sorted table
  (`proofs/Search.antt`'s `run_value-at`, with the loop's invariant in `proofs/Invariants.antt`), and
  each table's sortedness by computation where its lookup calls `lookup`. `classes`' functions are
  proved against `specs.Classes`, Julia's definitions on `category_code`, by the prover alone. Each table's answer is
  generated with it (`proofs/Tables.antt`). The root is `#![total]` and `#![never_panics]`, and its
  limit (`specs/Allows.antt`, #950) is `no_more`: no allocation, system call, IO or thread.
- **Proofs, bidi:** `start`, `step` and `balanced` are proved against `specs.Bidi`, a transcription of
  `update_bidi_state` with Julia's `Int` as a 64-bit word (`wrapping_add` and `wrapping_sub` are
  `up` and `down`).
- **Proofs, graphemes:** `step`, `simple`, `next_bc` and `is_break` are proved against the machine in
  `specs.Grapheme`, a transcription of utf8proc 2.12.0's `utf8proc_grapheme_break_stateful`. The lemma
  `breaks-are-rules` (`lemmas/Grapheme.antt`) proves that machine, run along any text of code points,
  breaks exactly where UAX #29's rules do, written as the standard writes them (GB3 to GB999, first match,
  each looking back over the text: Linker Extend* for GB9c, Extended_Pictographic Extend* ZWJ for GB11,
  an odd run of Regional_Indicators for GB12 and GB13). The state is an abstraction of the text before
  (`abs_bc`, `abs_icb`). It rests on every value of the table fitting (`fits`: no boundclass 0 or 20,
  and none of CR, LF, Control with an InCB, so GB9c never meets GB4 or GB5, which utf8proc checks in the
  other order), proved by computation over the table (`table-fits`).
- **Against Julia:** the generated table *is* the spec, so only a test ties it to Unicode.
  `is_print` is the categories Lu to Zs, Julia's definition; the generator stops if Julia's `isprint`
  is ever not that on a code point from 0 to 0x1fffff. `unicode_test` checks known values. **Every code point:**
  `tools/shell/unicode_check.sh` (#1452) runs the built `is_print`, `category::code`, `classes`' five,
  `textwidth` and case's five (#2000: each mapping as what it adds to the code point) on every code point from 0 to 0x1fffff (Julia's `Char`s that aren't malformed),
  through `tests/drivers/unicode`, and compares their runs with the reference Julia's, byte for byte;
  none differ (17,049 runs and ends, on 2026-12-26). The full presubmit runs it, a few seconds, and
  `tools/typescript/src/difftest.ts unicode` runs generated code points one at a time.
  The case table is Julia's `uppercase`, `lowercase`, `titlecase`, `isuppercase` and `islowercase` of
  each `Char` from 0 to 0x1fffff.
  The category table is Julia's `category_code` on every code point from 0 to 0x1fffff, read the same
  way; the generator first checks that `category_code` of each `Char` is that of its code point. The
  width table is Julia's `textwidth` of each `Char` from 0 to 0x1fffff.
  The grapheme table is read from Julia's behaviour, not from utf8proc's struct: after `a` (Other, no
  InCB), from state 0, `isgraphemebreak!`'s state is the next code point's own boundclass and InCB, on
  every code point.
- **Up to date:** presubmit's generated-files check (`tools/typescript/src/generated.ts`) reruns the generator
  under the reference Julia whenever its key changes (its scripts, the Julia, Base's source or an output) and compares `src/grapheme_table.rt`,
  `specs/GraphemeTable.antt`, `src/grapheme_samples.rt`, `src/bidi_samples.rt`, `src/category.rt`,
  `specs/Category.antt`, `src/width.rt`, `specs/Width.antt`, `src/case_table.rt`, `specs/CaseTable.antt` and `proofs/Tables.antt`,
  headers included, so a table from another utf8proc or Unicode version fails it. Without the reference
  Julia the check is skipped.

## Pitfalls

- **A table's lookup must call `lookup` with the table's own constants,** so that its sortedness is
  computed on them; a copy of the table in a spec would be a second table to keep in step.
- **Julia's `Char` can be malformed; a code point can't.** Julia's `isgraphemebreak!` breaks and sets the
  state to 0 at a malformed `Char`; a caller holding Julia's `Char`s does that before calling `is_break`.
- **utf8proc's grapheme rules move with Unicode.** 2.12.0 (Unicode 18) dropped GB9c's Consonant before
  the Linker. A new reference changes `specs.Grapheme` and the rules with it, and `breaks-are-rules`
  says whether the two still agree.
