# ast: Julia's Expr from the green tree

`to_expr(src, nodes)` reads a parse's green tree (`syntax`'s nodes in postorder, over its source) as
the abstract tree Julia's `Expr` is: JuliaSyntax's `node_to_expr`, for M4's subset (#284),
M5's control flow (#332), and every other head in one table (#296). The
interpreter of M4 (#286) evaluates it, and M5's lowering will take it as input.

`from_source(src)` is the same for a source of any length, through the parse lowering reads (`try_parse_validated`: none from 2^60 bytes on, #1209).

**Use it when** you need the meaning of a parse rather than its bytes: heads with their arguments in
Julia's order, symbols, and literal values.

**Not for** the bytes of a parse (use `syntax`'s nodes), or where Verne's `Expr` differs from Julia's
on purpose: an integer wider than 64 bits keeps its value (#293), and a node keeps its span instead
of a `LineNumberNode`.

## Modules

| Module | What it holds |
|---|---|
| `lib` | `Rule` and `rule_of`, the head table, and `Row` and `row_of`, the argument fixups of the heads that have them (#296); `Expr` (a literal, a symbol, a head with its node's source `Span` (#360; leaves and `named` carry theirs too), `kw`, a head `Named` by its text such as `+=`, an application `App(f, a)`, `Quoted`, Julia's `QuoteNode`, or `GlobalRef`, a module's name and a name in it), `Lit` (an integer's or a float's sign and exact magnitude, a `Bool`, a string's bytes (`Str`), a character's 32 bits (`Char`, Julia's layout: its bytes left-aligned), or the value `nothing`, which `(return nothing)` holds), `Entry`, and `to_expr`, proved equal to `specs.to_expr`; `spine(e)` (its head and its arguments, the latest first) and `fold(f, rev)` (`f` applied to them), for the passes that read an `Expr` (#348); `copy_expr` and `copy_lit`, proved equal to what they copy (`Expr` derives no `Clone`: its literals hold `Nat`s). |

## Specs

| File | What it defines |
|---|---|
| [`Lib.antt`](specs/Lib.antt) | `spine` and `is_app`; `negative` and `literal_power`, whether an expression is a power by a negative literal (`x^-1`, `x ^= -1`), which Julia lowers as `Base.literal_pow`'s (#940); `Expr` as an application spine (a node is its head applied to its arguments one at a time: AnTT's data types can't hold a `List Expr`), `size` (its nodes: a measure for recursion over it), `node`, `apply`, `leaf_expr`, the head table (#296: `Rule`, one for each branch of JuliaSyntax's `_node_to_expr` that Verne follows; `rule_of`, every head's rule; `rewrite`, and `inner_expr` by it; the rows: `Row`, `row_of`, `fix_args` with `coalesce` and `in_parens`, `reorder` with `gather`; the rewrites of calls, #296 layer 3: `call_rule` with `prime_of`, `split_do`, `with_do` and `call_head`, `juxtapose`, `op_eq`'s dotted names, `dot_ops`; names and definitions, layer 4: `macro_leaf`, `macro_name`, `lone_arg`, `module_expr`, `scope_decl` with `rehead`, `unquote_all`, `where_expr`; by the first child, `first_of` and `or_self`: `arrow_expr` with `arrow_left`, `function_expr` with `anon_sig`, `catch_expr`, `try_expr` with `try_parts` and `try_tail`, and `cmd_fix` with `uncmd`; generators and n-d arrays, layer 5: `gen_rule` with `gen_nest`, `gen_step` and `iter_specs`, `filter_expr`, `ncat_rule` with `dim_expr` and `dim_at`; `QuoteNode`, layer 6: `dot_expr` with `is_quote`, `quote_expr` with `quote_fix`, `syntactic`, `colon_quote`, `atom` and `not_bool`; `GlobalRef` and `nothing`: `core_ref`, `cmd_expr`, `doc_expr`, `return_expr`, and a `struct`'s docstrings, `body_docs` with `undoc`, `splice_docs` and `doc_parts`), the M5 rules (`op_eq`, `first_arg` with `first_rule`: `in_block`, `iterspec` (`to_eq`, `retag`) and `let_binds` (`lone`)), strings and characters (#70: `str_or`, `char_or`, `is_raw`, and `_string_to_Expr`'s `is_str`, `join2`, `glue`, `join_go`, `join_strs`, `string_of`), and the stack machine `take_args`, `step`, `entries`, `to_expr`. |

The conversion is a stack machine over the postorder, and an inner node is built by its head's rule
in one table (#296): `rule_of` gives each head a `Rule`, and `rewrite` applies it. The survey on #296
lists every head with what Julia does with it; the heads with no row yet come out as their green
head over their arguments.

The stack machine: each subtree leaves an entry (its `Expr`, or
none for trivia, its size in green nodes, and its root), and an inner node takes the entries its `descendants`
cover. The rules for M4: an infix call puts its operator first; parentheses give what they hold; a
number's leaf may start with its sign, which JuliaSyntax glues on (`-1`); hex, octal and binary
integers are literals with their base; `true` and `false` are `Bool` literals; a string chunk is a `Str` literal of its
bytes and a character a `Char` literal, as `syntax`'s `string_value` and `char_value` give them (#70;
a raw chunk, by its leaf's raw-string flag, is read raw; a bad one, which a validated parse has made
an error leaf, is a symbol as other leaves are); a symbol is named as
Julia names it, its text's NFC with Julia's fold (`normalize`'s `symbol_of`, #527); a `TOMBSTONE` node
isn't in the tree, and its children belong to its parent, as in `(a; b)`; any other node is its
green head over its arguments in order. A tombstone leaf (the parser leaves one in a triple-quoted
string whose last line is empty) has no `Expr`, as JuliaSyntax's tree has none.

The rules for strings and characters (#70), JuliaSyntax's `_string_to_Expr`: a `string` node joins
its adjacent `Str` literals into one, over both their spans (`glue`, `join_strs`); its chunks are
split where a triple-quoted string's indentation or a backslash before a newline is trivia, and
the parser has marked those already. One literal left alone is the string's value, over the node's
span (`string_of`); anything else, as with an interpolation, is `string` over its parts. A string
literal in parentheses, `"a$("b")c"`, is not joined: it is `(string "b")`, over the literal's span, as
`_string_to_Expr` wraps it (JuliaLang/julia#38501). Parentheses give what they hold before the
`string` rule runs, so the stack machine tells it which arguments they were: `take_args` reads each
entry's `Expr` as its node does (`arg_of`, `interp`, `wrap_str`; #1508). A `char`
node gives what it holds, as parentheses do. A command (`cmdstring`) is `Core.@cmd`'s call on its
string (layer 6, below).

The rows (#296 layer 2), JuliaSyntax's `fixup_Expr_child` and `_reorder_parameters!`: a call,
`dotcall`, `macrocall`, `ref`, `curly`, `tuple`, `vect` and `braces` fix their arguments by their
head's `Row` (`row_of`), under the rules `r_call` (the first three) and `r_args`. In a prefix call or `dotcall` (the PREFIX_CALL flag) and in `ref`, an `=`
argument after the first is a keyword argument, `(kw x v)`, in parentheses too (#307; `kw` is an
`Expr` of its own, as no green node is one). A `parameters` argument's `=` children are `kw` under
every head but `ref`, `curly`, `vect` and `braces` (#327). The trailing `parameters` arguments nest
from the end, each into the one before it (`f(a; b; c)` is `(call f (parameters (parameters c) b)
a)`), and the one they make goes second, after the callee, or first in a `tuple`, `vect` or `braces`
(`reorder`). A one-argument `.` over a name first in a call, `dotcall` or `curly` is the dotted name
(`.+(1, 2)` is `(call .+ 1 2)`, `coalesce`), unless it is in parentheses (`(.+)(1, 2)` keeps `(. +)`):
`parens` gives such a `.` its own span (`in_parens`), which ends after the name.

The rewrites of calls (#296 layer 3, `call_rule`), `_node_to_expr`'s branches for `call`, `dotcall`
and `macrocall`: an infix or postfix operator call puts its operator first, `dotcall`s too; the adjoint
`x'` is `(' x)`, and another postfix operator a call (`(call 'ᵀ x)`); a `do` block, the last of two or
more arguments, is taken off as its lambda (`(-> (tuple y) body)`, `split_do`) before the `parameters`
are placed, and the call goes inside a `do` with it, `(do (call f x) (-> …))`: the green `do` holds a
`tuple` first and the lifted one a call, which tells them apart (`is_lambda`); a prefix `dotcall`
`f.(x)` is `(. f (tuple x))`, and an operator's, `x .+ y` or `.!x`, a call of the dotted name
`.+` (`call_head`). Also: `2x` is `(call * 2 x)` (`juxtapose`), `x .+= y` is `(.+= x y)` (`op_eq`, the
name dotted), and a comparison's dotted operators, `(. <)`, are their names, `.<` (`dot_ops`).

Names and definitions (#296 layer 4): a macro's name is `@` and its name, `@.` is `@__dot__`, and
`@A.m`'s is the last part's, which the `.` has quoted, `(. A (QuoteNode @m))` (`macro_name`, `macro_text`); a string or command macro's name, `r` in
`r"…"`, is `@r_str` or `@c_cmd` (`macro_leaf`, in `leaf_expr`); `var"x"` is its name (`lone_arg`);
a `module` holds whether it isn't bare first (`module_expr`); `local const x = 1` is
`(const (local (= x 1)))` and `global (x, y)` is `(global x y)` (`scope_decl`, `rehead`); an
`import`'s path is `.` over its names, a `QuoteNode` unquoted (`unquote_all`); and `where` over braces
splices them, their `parameters` second (`where_expr`). Some rules read the node's first child's
kind and flags, as `_node_to_expr` does (`parseargs!`'s `firstchildhead`): each entry on the stack
keeps its root, `take_args` gives the first argument's (`first_of`), and `rewrite` takes it, or the
node itself if it has no argument (`or_self`). Three rules read it: `->` takes a lone argument out of
its tuple, unless the tuple had parentheses and a trailing comma, `(x,)`, and makes `(a; b=1)` a
block, `(block a (= b 1))`, unless an argument is a splat; its body goes in a block (`arrow_left`,
`arrow_expr`); the long-form `function (xs...)`'s signature is the splat, without a trailing comma
(`anon_sig`); and a `catch` whose first child is a `Placeholder` has `false` for its variable
(`catch_expr`). A `try` is Julia's `(try body var catch [finally] [else])`, `false` for a missing
`catch` or `finally` (`try_expr`, `try_parts`, `try_tail`). A custom command macro's `cmdstring`, ``c`a` ``,
is the string its `Core.@cmd` call holds when the macro's first child is its `CmdMacroName` (`cmd_fix`,
`uncmd`); through a dotted name, ``A.c`a` ``, Julia keeps the `Core.@cmd` call. `x' = 1` keeps its body out of a block,
as `_node_to_expr` does for an adjoint signature (`short_fn`).

Generators and n-d arrays (#296 layer 5): a `generator`, which the green tree keeps flat (its body,
then an `iteration` or a `filter` for each `for`), is rebuilt nested as `_node_to_expr` does: a
`generator` for each `for`, the last innermost, over what the later `for`s made and the `for`'s specs,
and a `flatten` (a `Named` head, as no green node is one) around each but the innermost:
`(x for a in A for b in B)` is `(flatten (generator (generator x (= b B)) (= a A)))` (`gen_rule`,
`gen_nest`, `gen_step`). An `iteration`'s specs are spliced, each as `=` (`iter_specs`, by `retag`,
`_append_iterspec!`); a `filter` stays one argument, its condition first and then its iteration's
specs, `(filter c (= a A))` (`filter_expr`). `ncat` and `nrow` hold their dimension, the node's
numeric flags as an `Int`, first, and `typed_ncat` second, after its type: `[1 2;;; 3 4]` is
`(ncat 3 (row 1 2) (row 3 4))` (`ncat_rule`, `dim_expr`, `dim_at`).

Leaf values (#296 layer 6): Julia's `QuoteNode` is an `Expr` of its own, `Quoted`, with no span (what
it holds has one). `a.b`'s second argument is one, unless it is one or a `quote` node already:
`(. a (QuoteNode b))`, `x.:(.+)` keeps its `quote` (`dot_expr`, `is_quote`). A quote of one name or
literal but a `Bool` is one too, `:x` is `(QuoteNode x)` and `:true` stays `(quote true)`
(`quote_expr`, `atom`). Before that, a quote's argument coalesces a one-argument `.`, as
`fixup_Expr_child` does (`quote_fix`): over a syntactic operator (`&&`, `||`, `.`, `...`, `->`, `=`,
`:=`; `syntactic`), in parentheses too, `:(.=)` is `(QuoteNode .=)`; over another name, only in a `:`
quote (its COLON_QUOTE flag, `colon_quote`) and without parentheses, `:.+` is `(QuoteNode .+)` and
`:(.+)` stays `(quote (. +))`. The parser allows a syntactic operator alone only in a quote.
Julia's `GlobalRef` is an `Expr` of its own too, a module's name and a name in it, with the node's span,
and `nothing` a `Lit`. A command, ``` `ls` ```, is `(macrocall (GlobalRef Core @cmd) "ls")`, its
chunks joined as a string's (`cmd_expr`, `core_ref`; a command's `$` is no interpolation); a
docstring before an expression is `(macrocall (GlobalRef Core @doc) "doc" f)` (`doc_expr`), but in
a `struct`'s body, where Julia's `Expr` has no `@doc`, it is spliced into the docstring and the field
(`body_docs`, `undoc`, `splice_docs`, `doc_parts`); and `return` alone is `(return nothing)`
(`return_expr`). (Julia's `LineNumberNode` in a `macrocall` isn't kept, as Verne keeps spans.)

The rules for M5's heads (#332), from `_node_to_expr`: `a ? b : c` is `(if a b c)`; `x += y`, whose
green node is `op=` over `x`, `+` and `y`, is `(+= x y)`, a `Named` head, and an `op=` over its
operator alone (`:+=`) is the symbol `+=`; a `DotsIdentifier` (`..` or `...` as a name) is its symbol; a `for`'s iteration specs
(green `in`, however written: `=`, `in`, `∈`) are each `=`, alone or in a `block` when there are
several; an `elseif`'s condition is in a `block` (where Julia keeps its line number); and a `let`'s
bindings leave their `block` when there is one, and it is a name, an `=` or a `::`. `if`, `while`,
`begin`, `local`, `global`, `break` and `continue` need no rule. Unlike JuliaSyntax, an integer wider than 64 bits stays a
literal with its exact value, where Julia makes it a `@int128_str`, `@uint128_str` or `@big_str`
macro call (#293). A literal keeps its
exact value; rounding a float is the evaluator's.

## Lemmas

[`lemmas/Spine.antt`](lemmas/Spine.antt), exported as `Rattle.ast.specs.Lemmas.Spine` for the passes
built on `ast`: `spine-apply` (`apply (spine e).0 (spine e).1 ≡ e`), `spine-of-apply` (and back, for
a head that isn't an application), `spine-head` (the head isn't one), `spine-smaller` (each argument
is smaller than `e`, the measure a pass recurses by) and `spine-head-size`.

## How it is checked

- **Mutants:** `bun tools/typescript/src/mutants.ts ast --all` (#1484): 396 of 401 killed, by the proofs (each
  function is proved equal to its spec) and the tests. The 5 that survive still prove `result ≡ spec`, so
  each computes the same function; `tests/mutants/ast.txt` gives the reasons (a `% 257` of a value
  below 256, bounds whose arms agree at equality, and `/ 513` for `/ 512` where the two differ only on
  flags whose `parens` bit is clear).
- **Tests** (`src/tests.rt`, #1189): `to_expr`, through `from_source`, on a statement of each rule
  above: infix and prefix calls, parentheses, `parameters` moved second, a glued sign, hex and float
  literals, `Bool`s, `+=` and `?:`; strings and characters (#70: escapes, a triple-quoted string's
  indentation, a backslash before a newline, interpolations, an overlong character); the rows (#296): nested `parameters`, `kw` in `ref` and
  `dotcall`, and `parameters` in `curly`, `vect`, `tuple` and `macrocall`; and the rewrites of calls
  (`calls_are_rewritten`): `dotcall`s, `'`, `2x`, `.+=`, comparisons, `.` coalesced or not, `do`
  blocks lifted (also as another call's last argument) and an `->` argument left alone; and names
  and definitions (`names_and_definitions`): macro names, `var`, `module`, `local`/`global`, `import`
  paths, `where`, `->`'s argument shapes, `function (xs...)`, `x' = 1` and `try` with each set of
  clauses; and generators and n-d arrays (`generators_and_arrays`): one `for` and several, specs
  spliced, `filter`s, comprehensions, and the dimension of `ncat`, `nrow` and `typed_ncat`; and
  `QuoteNode`s (`quote_nodes`): `a.b`, chained, called and already quoted, macros through dotted
  names, quotes of names, literals, `Bool`s and expressions, and dotted operators quoted; and
  `GlobalRef`s and `nothing` (`global_refs_and_nothing`): commands, a custom command macro's,
  docstrings before an expression and in a `struct`, and `return` alone.
- **Proofs:** `to_expr` returns exactly `specs.to_expr`, given that the leaves fit in the source
  (every parse's do, #282). Total. `proofs/Rows.antt` proves the rows' loops (`fix_args`, `reorder`'s walk back from the end, `apply_all`). `proofs/Stack.antt` relates the `Vec` stacks to the spec's lists
  (`pop-rev`, `snoc-rev`). Eight planted bugs were refused when it was written; eight more for M5's
  heads (`proofs/Heads.antt`), and five for spines (#348); four for `->`, `catch` and `try` (#296
  layer 4). `proofs/Generators.antt` proves `gen_nest`'s loop and `gen_node`'s body (#296 layer 5), and
  `proofs/Leaves.antt` `splice_docs`'s loop and `body_docs` (layer 6). `proofs/Strings.antt` proves
  strings' (#70): `glue`'s two ways and `join_strs`'s loop, a `Vec` whose end is the spec's list's head.
- **Spans (#360):** a node's head carries the node's byte range, from the green tree: an inner node's
  is `inner_span`, from the byte after its subtree back by its width. A `struct` (#740, `struct_expr`) is Julia's
  `Expr(:struct, mutable, name, body)`: JuliaSyntax's mutable flag a literal first, with the node's span. A head a rewrite makes (`to_eq`,
  `retag`, `in_block`'s `block`, `op_eq`, `short_fn`'s `=` and `block`) keeps the span of the node it
  came from. A short-form definition `f(x) = body` (#656, `is_short_fn`: `function` with the short-form
  flag) is `=`, its body in a block unless it is one, as `node_to_expr` makes it. `lower`'s test
  `heads_carry_source_spans` checks statements', a call's and leaves'. A leaf (`lit`, `sym`) carries its own bytes' span (`leaf_span_of`); a name a rewrite makes (`op_eq`'s `+=`, `dots_name`'s) its node's.
  `to_expr_at(src, nodes, start)` uses the same conversion with an offset on green node spans
  (#4030). It reads each leaf's bytes from `src` and adds `start` to its position in the result.
- **The differential test:** [`tools/typescript/src/difftest.ts`](../../../tools/typescript/src/difftest.ts) `ast` runs
  [`driver`](driver) on programs (`astprog`), a seventh each: heads with rows (`argsprog`, #296: calls,
  `ref`, `curly`, `tuple`, `vect` and `braces` with `=` arguments and nested `parameters`), the
  rewrites of calls (`callprog`, #296 layer 3: `dotcall`s, postfix `'` and `'ᵀ`, `2x`, `.op=`,
  dotted comparisons, `.` first in a call or `curly` with and without parentheses, `do` blocks after
  calls, with `parameters` and inside another call; and `QuoteNode`s, layer 6: `a.b`, `f.a(x)`, `x.:y`,
  quotes of names, literals and expressions, and dotted operators quoted, coalesced or not), names and
  definitions (`nameprog`, layer 4: macro calls with and without parentheses and `do`, through dotted
  names (`@A.m`, `A.@m`), string and command macros, also dotted (``A.c`a` ``), and bare commands, `var"…"`, `module`, `local` and `global` with `const`
  or a tuple, `import` and `using` paths, `where` with braces, `->` with each shape of arguments,
  `function (xs...)` with and without a trailing comma, and `try` with each set of clauses), generators
  and n-d arrays (`genprog`, layer 5: generators and comprehensions, bare, in brackets, typed and as a
  call's argument, with one to three `for`s of one or two specs, `if`s, and `ncat`, `nrow` and
  `typed_ncat` from runs of `;` of each depth), function definitions (`defprog`, #656: long and
  short forms, `function f end`, annotated arguments, a return type, `return` with a value or alone,
  `(+)(x)`; and type definitions, #740: `abstract type`, `struct` and `mutable struct`, fields with
  docstrings; and docstrings before definitions); string and character literals (`gen_string_program`, #70: strings
  dense with escapes, good and bad, triple-quoted ones indented, a backslash before a newline,
  interpolations of names, calls and string literals (#1508), and characters); and the rest
  `m5prog`: half M4's (`m4expr`: numbers with and without signs,
  names, `true`, `false`, `nothing`, arithmetic, comparisons and their chains, `!`, `&&`, `||`,
  parentheses, calls, assignment, statements), half M5's statements around them (`if`, `elseif`,
  `else`, `?:`, `while`, `for` with each way to write its specs, `let`, `begin`, compound assignment,
  `local`, `global`, `break`, `continue`, nested), and compares each `Expr` with JuliaSyntax's `parseall(Expr, ...)` as an
  S-expression. Presubmit runs it when this crate or the difftest tools change.

## Pitfalls

- **Parentheses are gone before the parent's rule runs** (#1508). JuliaSyntax keeps `parens` until the
  parent's `fixup_Expr_child`, and `_string_to_Expr` reads them; here a rule that must know which
  arguments were parenthesized learns it from the entries, in `take_args` (`interp`), not from the
  `Expr`s, which are the same either way.
- **A literal's text includes its sign.** The first run of the differential test found that `-1`
  read as 0, here and in `syntax`'s `float_check` (#294). Read a number past `sign_width`.
