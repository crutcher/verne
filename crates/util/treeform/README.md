# treeform: the `.tree` form of a syntax tree

`write` gives a syntax tree's text in the `.tree` form, JuliaSyntax's S-expression with one node on each line, and `read` gives the tree at the start of such a text. The two are proved inverse, in both directions. This is layer 1 of [#755](https://github.com/crutcher/verne/issues/755): parse tests are to be pairs of a source and its expected `.tree`. Today only [`tests/conformance/treeform`](../../../tests/conformance/treeform/README.md) uses it, on the parse corpus. The crate knows the form, and nothing of Verne's own trees.

**Use it when** a test or a tool reads or writes a `.tree` file, or shows a tree as text that has to read back.

**Not for** a tree on one line, as JuliaSyntax's `show` prints it: that is ambiguous, since a leaf can hold spaces and parentheses. Nor for `.green` files, which are [`syntax_matchers`](../../verne/syntax/matchers/README.md)'.

```rust
use treeform::{read, write, Tree};

// "(call-i\n  x::Identifier\n  +::Identifier\n  1::Integer)\n", then perhaps diagnostics
match read(text, true) {
    Ok((tree, end)) => { .. }        // text[..end] is the tree's, and text[end..] what follows it
    Err(e) => { .. }                 // e.line, and e.reason.text() in words
}
```

| Item | What it is |
|---|---|
| `Tree` | A `Leaf` (its `text`, and its `kind` if that is known) or a `Node` (its `head` with JuliaSyntax's flags, as `call-i`, and its `children`). |
| `write(tree)` | The tree's text, `specs.write`, or `None` if it nests deeper than `MAX_DEPTH`. |
| `read(text, kinds)` | The tree at the start of `text` and where the text after it starts, or a `ReadError`. With `kinds`, a leaf that ends in `::Kind` has that kind; without, a leaf is its whole text. |
| `well_formed(tree, kinds)` | Whether the form holds `tree`: `specs.well_formed kinds` and no deeper than `MAX_DEPTH` (`specs.fits`), the hypotheses of `read-write` and `write-injective`. |
| `ReadError`, `Reason` | The line, counted from 1, and why. `Reason::text` is the reason in words. |
| `MAX_DEPTH` | 2000: how many inner nodes may stand one in another. |

## The form

- One node on each line, a child indented two spaces more than its parent.
- An inner node is `(` and its head. A leaf is its text, then `::Kind` if its kind is known.
- Each `)` follows the last child of the node that it closes, and each line ends in a line break.

The reader counts a line's `)`s from the next line's indentation and takes exactly that many off its end. So a leaf's text may hold spaces and parentheses. The tree ends at the first line that isn't indented, and what follows it (`tree.jl`'s diagnostics) is left to the caller.

**Which trees it can hold** is `specs.well_formed kinds`:

- no head and no leaf's text holds a line break;
- no leaf's text starts with a space, which would read as indentation, or with `(`, which would read as a node;
- with `kinds`, a kind is a name (a letter, then letters, digits and `_`), and a leaf with no kind doesn't end in what reads as one (`a::b`). Without `kinds`, no leaf has a kind.

A head may hold spaces: nothing in this form needs it not to. JuliaSyntax writes a childless node and a leaf in parentheses alike (`(error)`), and both read as a `Node` with no children.

**Where it differs from [`jtree.ts`](../../../tools/typescript/lib/jtree.ts)**, which reads and writes the same form:

- The last line must end in a line break. `jtree.ts` also takes a text without one, which would then write back other bytes.
- A lone leaf reads as a tree, since `write` takes any tree. `jtree.ts` asks for a `(`.
- Whether leaves have kinds is the caller's to say. `jtree.ts` can also require a kind on each leaf.

## Proofs

[`specs/Lib.antt`](specs/Lib.antt) has the writer (`show`, `write`), the reader (`read`), and the trees that the form can hold (`well_formed`, `fits`). The code is proved equal to `write` and `read`, and these theorems are about them, so a reader of the claims needs only `write`, `well_formed` and `fits`:

- [`read-write`](lemmas/Reading.antt): `read kinds (write t ++ rest) ≡ Ok (t, rest)`, for each well-formed `t` no deeper than `MAX_DEPTH` and each `rest` that isn't indented.
- [`write-read`](lemmas/Writing.antt): if `read kinds s ≡ Ok (t, rest)`, then `s ≡ write t ++ rest`, `t` is well formed and no deeper than `MAX_DEPTH`, and `rest` isn't indented.
- [`write-injective`](lemmas/Writing.antt): two such trees with one text are one tree, if both are well formed for the same `kinds`. With kinds unread, a leaf `x::Identifier` has the text of a leaf `x` of kind `Identifier`.

They are exported as `Rattle.treeform.specs.Lemmas.*`. The reader works a line at a time with a stack of open nodes. For the first theorem, a tree's lines leave the reader as if the tree had been handed to it whole (`run-tree`), by induction on the tree. For the second, each line keeps the text that the open nodes were read from (`before`, `row-sound`).

## How it is checked

- **Proofs:** each function is total and proved equal to its spec when the crate is built (`bazel build //crates/util/treeform`), `well_formed` to `fits MAX_DEPTH && well_formed`, and the theorems above are proved of the specs. The claims are listed in [`PROOFS.md`](PROOFS.md).
- **Planted bugs:** each claim was checked by planting bugs in the code and in the specs and seeing the build refuse them.
- **Tests** ([`src/tests.rt`](src/tests.rt)), on the runner, each claim proved at build (`prove_true!`) where the build's tactic finishes it (ADR 0005's ladder): `well_formed` on each of its conditions, alone and under a node, and why each kind of bad text is refused and on which line (`read`'s `lines` clause, `specs.read_line`; #1881), are proved; the tree that `read` takes from a call and from leaves that hold parentheses and spaces is proved well formed. Run instead, and saying why at each: the texts of those trees (the tactic stops before it has compared texts that long), the end where nothing follows a tree, and a tree of `MAX_DEPTH` levels read, written and dropped on a test thread's stack.
- **The corpus:** [`tests/conformance/treeform`](../../../tests/conformance/treeform/README.md) reads and rewrites each of JuliaSyntax's 320 trees byte for byte.
- **Not proved:** that the end `read` gives is within the text where nothing follows the tree (its spec says only what is left from there, so a caller must check before it slices up to it); and that the native stack is deep enough for `MAX_DEPTH`. Tests check both. A `Tree` built by hand can be deeper than `MAX_DEPTH`: `write` refuses it, but dropping it recurses as deep as it goes.

## Pitfalls

- **`Tree` has no `==`.** Compare two trees by what `write` gives: `write-injective` says that trees with one text are equal, if both are well formed for the same `kinds` and no deeper than `MAX_DEPTH`, which `well_formed` checks. A tree that `read` gave always is (`write-read`).
- **Pass `kinds: false` for `tree.jl`'s files.** They have no kinds, and a leaf such as `var"a::b"`'s would lose its end to a kind that isn't there.
- **A leaf can fall outside the form.** `var"(a"` and `var" a"` give leaves that start with `(` and with a space, which no reader of this form can tell from a node and from indentation. `write` still writes them, but `read-write` doesn't cover them: check `well_formed` first.
