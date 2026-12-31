# ast: proof ledger

What `ast` claims, and how each claim stands (#369; the format is `tools/typescript/src/proof_ledger.ts`'s).

| Id | Claim | Status | Rests on |
|---|---|---|---|
| `ast.to_expr` | `to_expr` is `specs.to_expr`: Julia's `Expr` from the green tree, for M4's and M5's heads, the rows of #296, its rewrites of calls (layer 3), its names and definitions (layer 4), its generators and n-d arrays (layer 5), and its leaf values (layer 6: `QuoteNode`, `GlobalRef` for `@cmd` and `@doc`, a `struct`'s docstrings spliced, `(return nothing)`) | proved: `to_expr` | `normalize.symbol_of` |
| `ast.to_expr_at` | `to_expr_at` is `specs.to_expr_at`. A green node's span starts at its offset in the source plus `start`. Leaf bytes come from their offsets in the source (#4030). | proved: `to_expr_at` | `normalize.symbol_of` |
| `ast.rule_of` | `rule_of` is `specs.rule_of`: each head's rule in the table (#296) | proved: `rule_of` | |
| `ast.row_of` | `row_of` is `specs.row_of`: each head's argument fixups (#296) | proved: `row_of` | |
| `ast.julia` | `specs.to_expr` is JuliaSyntax's `Expr` on M5's programs, and on #296's heads with rows, rewrites of calls, names and definitions, generators and n-d arrays, and leaf values | checked: `difftest ast expr` | `syntax.julia`, `normalize.symbol_of-julia` |
| `ast.marks` | every function ends and never panics, but those that state an exemption with its reason (`#[partial]` for a printer or a test, `panics_only_if` for an abort by design); a caller's proof uses both | proved: `marks` | |
| `ast.literal_power` | `literal_power` is `specs.literal_power`: whether an expression is a power by a negative literal (`negative`), `x^-1` or `x ^= -1`, which Julia lowers as `Base.literal_pow`'s (#940) | proved: `literal_power` | |
| `ast.strings` | `to_expr`'s strings and characters (#70): a `String` or `CmdString` leaf is `syntax.string-value`'s bytes, a `Char` leaf `syntax.char-value`'s `Char`; a `string` node's adjacent literals are joined (`join_strs`), one left alone being the string's value (`string_of`), as `_string_to_Expr`; a `char` node is what it holds; a tombstone leaf has no `Expr` | proved: `to_expr` | `syntax.string-value`, `syntax.char-value` |
| `ast.strings-julia` | the spec's strings and characters are JuliaSyntax's `Expr` on programs dense with them (`gen_string_program`): escapes, triple-quoted indentation, a backslash before a newline, interpolations, also of a string literal (`"a$("b")"`, wrapped in a `string` of its own, #1508), characters | checked: `difftest ast expr` | `ast.strings`, `syntax.string-value-julia`, `syntax.char-value-julia` |
