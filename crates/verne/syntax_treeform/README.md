# syntax_treeform: Verne's parse tree in the `.tree` form

`project(src, nodes)` gives the tree that JuliaSyntax's `SyntaxNode` shows of the parser's green tree, in [`treeform`](../../util/treeform/README.md)'s `Tree`, as `tests/conformance/tools/tree.jl` writes JuliaSyntax's: trivia goes, heads keep their flags (`call-i`, `tuple-p`, `toplevel-;`), and each leaf is a name's text, or a literal's value as Julia's `repr` writes it. It is layer 2 of [#755](https://github.com/crutcher/verne/issues/755), proved equal to its spec. `passes(depth, src, expected)` is layer 3: whether a parse test, a source and its `.tree` text, passes, proved equal to `specs.passes`. `source::source(tree)` is layer 4, data back to source: Julia source for a tree, proved equal to [`specs/Source.antt`](specs/Source.antt). [`tests/conformance/parser/check`](../../../tests/conformance/parser/check/README.md) runs it on the parse corpus, against Julia's trees.

**Use it when** a test or a tool needs the parser's tree as Julia shows it, or as text that reads back (`treeform::write`), or checks a source against the tree it should parse to (`passes`), or needs source for a tree (`source`).

**Not for** the lossless tree, with trivia and spans: that is `syntax`'s nodes, and their green text is [`syntax_matchers`](../syntax/matchers/README.md)'. Nor for literals' values themselves: those are `syntax`'s `literal` and `escapes`.

```rust
use syntax_treeform::project;
use treeform::write;

let nodes = parse_all(depth, src, &tokenize(src)).out;
match project(src, &nodes) {
    Some(tree) => write(&tree),    // "(toplevel\n  (call-i\n    a\n    +\n    b))\n" for `a + b`
    None => ..,                    // the nodes aren't one tree
}
```

| Item | What it is |
|---|---|
| `project(src, nodes)` | The tree, `specs.project`, or `None` if `nodes` (in postorder) aren't one tree over `src`. |
| `passes(depth, src, expected)` | Whether `src`'s validated parse (a source of any length), projected, and the tree the `.tree` text `expected` reads to are both there, the first well formed, and written alike (`specs.passes`): a parse test. A pass proves that the source parses to the expected tree (`passes-tree`). |
| `source::source(tree)` | Julia source for `tree` (its leaves with their kinds, `treeform::read(text, true)`), as tools/typescript/lib/jtree.ts's `source` writes it with no layout drawn: spaces around each infix operator, a statement on each line, no brackets that precedence doesn't need (`Source.source`). `None` for a tree deeper than `MAX_DEPTH`, or with a form or an operator the printer doesn't know, or a part out of its place. |
| `head_text(head, flags)` | A head with the suffixes of its flags, as `untokenize(head)` writes them (`specs.head_text`): `call-i`, `error-t`, `nrow-2`. |
| `error_head(head)` | Whether a head's kind is an error (`specs.error_head`): such a leaf shows as a node with no children, `(error)`. |

## The projection

[`specs/Lib.antt`](specs/Lib.antt) follows JuliaSyntax's `_to_SyntaxNode` and `_show_syntax_node_sexpr` (`JuliaSyntax/src/porcelain/syntax_node.jl` in Julia 1.14.0-rc1):

- **Trivia goes,** with all under it, unless it is an error (`should_include_node`).
- **A tombstone is no node:** what is under it stands in its place, as `syntax_matchers::tree::green` reads it, even when it is marked trivia (the parser puts a dotted operator's `.` under one). A tombstone that is a leaf goes.
- **`parens` around one child** is that child (`keep_parens = false`).
- **An inner node** is its head with the suffixes of its flags. A token's kind is named as `untokenize(kind)` names it (`syntax`'s `kind_text`; an error kind with `unique = false`, `Error**`), and the syntax kinds as [`names.rt`](../syntax/matchers/src/names.rt) has them.
- **An error leaf** is a node with no children, its head in parentheses: `(error)`, `(error-t)`, `(ErrorInvalidOperator)`.
- **Another leaf** is its text (`leaf_text`):
  - a name or an operator: the name Julia makes of it, [`normalize`](../../util/normalize/README.md)'s `symbol_of` (NFC and Julia's fold, so `·` is `⋅`); a raw name's (`var"a\"b"`, flag bit 9) text is read as `unescape_raw_string` reads it first (`name_text`);
  - a keyword: its text as it is;
  - a number: its value as `repr` writes it (`number_text`, [`specs/Number.antt`](specs/Number.antt), from `syntax::literal`'s readers). A decimal integer is signed decimal (`1_000` is `1000`, `+1` is `1`). A `0x`, `0b` or `0o` literal is its unsigned type's hex, padded to the type's width, the type picked from the digits written as `parse_uint_literal` picks it (`0b101` is `0x05`, `0o400` is `0x0100`); past a `UInt128` it is a `BigInt` in decimal. A `Float64` is rounded once to binary64 (`nat`'s `ratio_to_f64_bits`) and printed as Julia prints it (`base`'s `print_float`, shortest digits): `1e3` is `1000.0`, `1e-400` is `0.0`. A `Float32` keeps its text (#1523), as does a float whose net exponent is past 5000;
  - a string's or a command's chunk: its value (`syntax::escapes::string_value`: escapes decoded, or a raw chunk's backslashes read, flag bit 9) as `repr` writes it, `escape_string(s, ('"', '$'))` in quotes (`syntax::messages::repr_invalid`), so `\x41` is `A` and a `"`, `$` or `\` is escaped again (`string_text`). A bad escape has no value, `✘`;
  - a character: its value (`char_value`) as `show(io, c::Char)` writes it (`syntax::messages::repr_char`), so `'\x41'` is `'A'` and `'\u200b'` stays escaped; not one character, `✘` (`char_text`);
  - a string macro's name: `@r_str`, a command macro's `@x_cmd`, and the empty placeholder of a `catch` with no name `□`;
  - any other token, kept in an error: `✘`, Julia's value that doesn't read.
- The walk reads the nodes in postorder with two stacks, the subtrees read so far (`items`: how many nodes are under each root, and where its trees start) and their trees. An inner node takes as many items as it has descendants, and its children are their trees. `project` is `None` when a node claims more descendants than the items before it hold, or when what is left at the end isn't one tree.

**Where a leaf isn't Julia's.** JuliaSyntax shows each literal's value (`repr`). The projection does too, but:

- a `Float32` keeps its text: `1f-2` for `0.01f0`, `1f-50` for `0.0f0` (#1523; `2.5f0` agrees, being its own `repr`);
- a float literal past 5000 in its net exponent keeps its text, where Julia has `ErrorNumericOverflow`, or `0.0`;
- an operator with no text (a synthetic token) is `Symbol(untokenize(kind))` in Julia, and empty here. None of the corpus has one.

[`tests/conformance/parser/known_differences.txt`](../../../tests/conformance/parser/known_differences.txt) lists the files that differ now, by cause.

**Over the validated tree.** A bad escape, or a character literal of more than one character, is an error leaf in Julia's tree (`ErrorInvalidEscapeSequence`, `ErrorOverLongCharacter`). `syntax::validate::parse_validated` marks them so, and `parse_all` doesn't, so a check against Julia projects `parse_validated`'s nodes, as `passes` does (through `try_parse_validated`, which takes a source of any length and has no tree for one of 2^60 bytes or more). Over `parse_all`'s, such a chunk is `✘`, Julia's value that doesn't read.

**Leaves the form can't hold.** `var"(a"` and `var" a"` give leaves that start with `(` and with a space, and a raw `var"…"` can hold a line break: `treeform`'s `well_formed` refuses them, and JuliaSyntax's own `.tree` of them doesn't read back either. The projection gives them as they are, so `treeform::write` writes a text that `read` doesn't give back. A check calls `treeform::well_formed` first, as `passes` does.

### The claim of layer 3

A parse test is a source `s` and its `.tree` text `T`. `specs.passes d s T` (end of [`specs/Lib.antt`](specs/Lib.antt)) holds when `parsed d s`, the parser's validated tree of `s` (`try_parse_validated`, which marks bad escapes as Julia does, and has none from 2^60 bytes on) projected, is there and well formed (`treeform`'s `well_formed false`), the tree that `read false T` gives is there, both are no deeper than `MAX_DEPTH`, and they are `same_bytes` as `write` writes them. `passes` decides it, proved. What a pass gives is proved in [`proofs/Pair.antt`](proofs/Pair.antt):

> `passes-tree`: if `read false T ≡ Ok (u, rest)` and the test passes, then `parsed d s ≡ some u`: the source parses to the tree its `.tree` text reads to.

On the way: `passes-parses` and `passes-reads` (`parsed d s` isn't `none`, and `read false T` isn't an error), `passes-writes` (the two trees are written alike, fit, and the projected one is well formed), and `passes-same` (they are one tree, by `treeform`'s `write-injective`: a read tree is always well formed, by `write-read`).

The well-formedness check matters: a projected leaf can start with `(` or a space (see above), and `var"(a)"`'s leaf `(a)` is written as a node `(a)` with no children is, so without it the test would pass with two trees that differ. [`tests/conformance/parser/check`](../../../tests/conformance/parser/check/README.md) checks the claim on each test of the parse corpus; that the parser's output is one tree for every source (#21) would let it say more.

### The printer: layer 4

#755's plan for layer 4 is data back to source: a Rattle printer with the contract of jtree.ts's (#748), checked first against JuliaSyntax, proved through the parser later. This is that reading. `source` writes a tree at jtree.ts's canonical layout (no layout drawn), and is proved equal to its spec, `Source.source`. [`specs/Source.antt`](specs/Source.antt)'s header says how it works and where it differs from jtree.ts: it prints bottom up, each subtree giving its parent a `Piece` (its form, its text and its precedence), so that each step reads its children's pieces and never their trees; a form that only stands inside another (an `in` of a `for`, an `elseif`, a `block` as a body, a call's `parameters`) has a `part` instead of a text. It refuses some trees that jtree.ts prints as source of another tree, and indents a block inside an expression with the statement around it.

What the printer's source parses to is checked, not proved: `tools/typescript/src/jtree_check.ts --rattle` sends generated programs through [`driver/`](driver/README.md), which prints each with `source` and parses it back with `passes`. Each source must be jtree.ts's (up to indentation), JuliaSyntax must read it as the tree printed, leaf kinds and all, and so must Verne's parser. The proof that `parse (source t)` projects to `t` is still to come.

## How it is checked

- **Proofs:** every function is total, never panics, and is proved equal to its spec when the crate is built (`bazel build //crates/verne/syntax_treeform`): `project` to `specs.project`, `passes` to `specs.passes`, `source` and each of its steps to `Source`'s, `head_text` to `specs.head_text`, `error_head` to `specs.error_head`, a number's leaf to `Number.number_text`, and a string's, a character's and a name's to `string_text`, `char_text` and `name_text`, built on `syntax`'s proved readers and printers. The loops' invariants are in [`proofs/Invariants.antt`](proofs/Invariants.antt), and the steps the tactic doesn't take (a pop from a list read from its end, an item taken off the stack, a tree moved) are lemmas in [`proofs/Steps.antt`](proofs/Steps.antt), and the digit loops' (`decimal_go`'s fuel doesn't matter past the number itself) and the number's cases in [`proofs/Number.antt`](proofs/Number.antt). What a passing parse test gives is in [`proofs/Pair.antt`](proofs/Pair.antt), from `facts`' `same_bytes-same` (bytes that `same_bytes` finds the same are equal). The printer's steps that the tactic doesn't take (a scan's end, a comparison's last operator, a call's last argument read from its end) are in [`proofs/Source.antt`](proofs/Source.antt). The claims are listed in [`PROOFS.md`](PROOFS.md).
- **Planted bugs:** `passes` comparing a text with itself, a misspelled head name, `\n` escaped as `\t`, an item as big as the count taken, `parens` around two children spliced, and a flag bit read as its complement each failed the build.
- **Mutants:** `bun tools/typescript/src/mutants.ts syntax_treeform --all` (#1484): 787 of 802 killed, by the proofs (each function is proved equal to its spec) and the tests. The 15 that survive still prove `result ≡ spec`, so they compute the same function; `tests/mutants/syntax_treeform.txt` gives each one's reason (a bound where both arms agree, a dead arm, a flag reset before it is read). One shows dead code: in `call_i_text` the right operand's `| (p == 7)` never changes the result, since a comparison isn't right-associative.
- **Tests** ([`src/tests.rt`](src/tests.rt)): small programs, each projected and written, against what `tree.jl` gives for them under Julia 1.14.0-rc1; every head suffix, including those the corpus doesn't reach (`nrow-255`, `module-bare`, `<:-,`); nodes that aren't one tree, or that a tombstone splices; strings, commands and characters with escapes (`\"`, `\$`, a NUL before a digit, `\u200b` before a hex digit, invalid UTF-8, raw strings, a raw name), against `tree.jl`'s tree of them; and numbers of each kind, against JuliaSyntax's leaves for them (`Int128` and `BigInt`, each unsigned width, octal's value test, floats plain and in `e` form, underflow, `-0.0`); and parse tests that pass (laid out three ways, and with diagnostics after the tree) and fail (another tree, a tree that doesn't read, a number as written rather than as its value, a projection that isn't well formed).
- **A float literal's value is `parse`'s** (#2002): on 10,000 generated texts that the lexer reads as one `Float64` literal and Julia's `parse(Float64, s)` reads too (decimals with or without a point and exponent, `0x` hex floats with a `p` exponent; no `_`, `f`, `0X`, sign or space, which only one grammar takes), `float64_value` of `syntax::literal::scaled` is numtext's `floats::read_f64`, negated too; where the literal rounds to an infinity `read_f64` says `FloatOverflow`, and where a nonzero literal rounds to zero `FloatUnderflow`. Both round the exact value once, by nat's `ratio_to_f64_bits`. It lives here because this crate reads both: numtext is a utility and can't depend on `syntax`.
- **The printer:** trees in the `.tree` form print as jtree.ts prints them, each parsing back to its tree through `passes`: precedence and associativity, prefix calls and negative literals, comparisons, calls with keywords, splats and parameters, tuples, juxtaposition, `if`/`elseif`/`else`, `for` with `outer`, `while`, functions long and short, `let`, `local`, `op=`, statements after `;`, and a block as a value; trees with no source (an unknown head or operator, the wrong number of children, a part out of its place, a bare tuple that would need brackets); and the deepest tree prints on a test thread, one level deeper has none. `tools/typescript/src/jtree_check.ts --rattle` (presubmit runs 2000 programs; 20000 with `--seed 7` agree too) checks them against jtree.ts, JuliaSyntax and Verne's parser.
- **Against Julia:** [`tests/conformance/parser/check`](../../../tests/conformance/parser/check/README.md) runs `passes` on each of the parse corpus's 321 tests, each a source and the `.tree` that `tree.jl` wrote: 319 pass, and the 2 others are known differences, by cause.
- **Not proved:** that the spec is JuliaSyntax's: the corpus checks that. That the printer's source parses back to the tree: `jtree_check.ts --rattle` checks that. Mutation runs (`bun tools/typescript/src/mutants.ts`) haven't been run.

## Pitfalls

- **A tombstone can be marked trivia.** The parser emits one over a dotted operator's `.` (`a .== b`) with the trivia flag. Read as trivia, it took the operator with it; a tombstone is checked first.
- **`Tree` has no `==`.** Compare two trees by what `treeform::write` gives.
- **The tree can be deeper than `treeform::MAX_DEPTH`,** and then `write` gives `None`.
