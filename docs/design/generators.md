# Program generators as trees

#746 asked whether verne's program generators and analysis tools could share a tree form with
templates, instead of building Julia source by concatenating strings. This note records what was
decided and the plan. The survey is on #746.

## Why

- **The generators re-encode the grammar.** `tools/python/difftest.py` has 52 `gen_*` functions.
  About 530 of their lines build Julia programs as bytes. The expression grammar is written out five
  times, and the statement grammar three.
- **Their bugs are syntactic, and found late:**
  - nine workaround comments for hazards (`++`, `||`, `&(` read as `ccall`, `<|`, named tuples);
  - an unparenthesized `||` that stalled a run for about 2.5 hours (spill 034);
  - a promise in a docstring ("no call recurses") that the program text couldn't keep
    (recursion through a redefinition, #753).
- **Two helpers re-scan the bytes they just built,** to recover structure a tree would keep.

## What Julia offers

Julia 1.14 has no interchange format for its AST or IR:
- `Expr` prints and reparses for almost everything the generators make.
- JuliaSyntax's `SyntaxNode` prints an S-expression (with each leaf's kind on request), but has no
  reader and no unparser.
- Lowered IR has display forms only. JuliaLowering, the default lowerer in 1.14, prints golden IR in
  its tests; there, a method that fills defaults calls `slot₁/#self#(called)`, the recursion contract
  #745 keeps.

## The decisions (#746)

1. **The shared form is JuliaSyntax's `SyntaxNode` S-expression, with each leaf's kind.** It keeps
   the surface distinctions programs depend on: `?`, juxtaposition, infix and prefix calls (`call-i`,
   `call-pre`), `=` versus `kw`. It has no trivia and no parentheses, so a printer owns them. It is
   the form the conformance `.tree` files already use. The `Expr` S-expression (`ast.jl`'s `sx`) stays
   for ast's difftest.
2. **The printer draws its layout** (spacing, `;` or a newline, optional parentheses) from the
   generator's choice stream, so the lexical variety the generators give today survives.

## The layers (T1, #240)

1. **`tools/python/jtree.py` (#747; now `tools/typescript/lib/jtree.ts`, #829):** `Node` and `Leaf`, and the one-node-per-line text form, read
   and written.
   - Indentation gives the structure, so the reader takes off exactly as many `)` as close after each
     line. That makes leaves with spaces or parentheses (`var"a b"`) unambiguous, which the one-line
     form isn't.
   - Every conformance `.tree` file round-trips byte for byte.
2. **A source printer (#748),** with JuliaSyntax's precedences, and a **round-trip difftest**: a
   generated tree is printed with drawn layout, JuliaSyntax parses it (a `tree` operation in the
   syntax oracle), and its S-expression must equal the tree's.
   What the round trip found, each now a rule in `jtree.source` and a unit test:
   - **The tree records some layout:** `;` between statements (`toplevel-;`), a tuple's brackets
     (`tuple-p`, and `tuple-p-,` for `(a,)`), and a function's short form (`function-=`). The
     generator chooses those as part of the tree. Spacing and needless brackets are free to draw.
   - **`-1` is a literal, but `-(1)` and `- 1` are calls.** A prefix call on a number is printed
     `-(1)`.
   - **A prefix call on a tuple has no source:** `-(a, b)` is a call and `- (a, b)` an error. The
     printer refuses that tree, and generators must not make it.
   - **Precedence:**
     - Julia's order is plus, times, rational, bit shift, power. `8 % 4 >> y` is `8 % (4 >> y)`.
     - A prefix call and juxtaposition bind looser than `^` (`-x ^ 2`, `4y ^ 2`).
     - `+`, `*` and `:` chain (`(call-i a + b c)`), so a chain's own left operand is bracketed.
     - A comparison's operand that is a comparison is bracketed, or it would chain.
   - **Every tree prints to source that reads back as it, or raises `PrintError`:**
     - A head with more or fewer children than it has in Julia is refused, and so is a leaf that
       isn't spelled as Julia shows it (`1.50`, `-0`, `µ`).
     - `=>` binds just above assignment: `a => b < c` is `a => (b < c)`, and `if a => b` an error.
     - `$x` is `$(x)` before text that could join the name. A string on the line before a statement
       documents it, so a blank line follows it.
     - `a <: b` is `(<: a b)` and `<:a` is `<:-pre`, so `(call-i a <: b)` is refused.
     - A `return`, `break`, `local` or `global` that is an operand is bracketed, and so is the base of
       `[…]` or `{…}` unless it binds as an atom.
   - **Hazards in the text:** a range in a `?` branch must be bracketed (`a ? (x : y) : b`).
     Unspaced operators can lex as one (`a--b`). An operand that starts with `(` after a prefix
     operator reads as a call (`!(2,) ^ y`).

3. **Templates (#749):** S-expression text with holes (`(call-i ?a + ?b)`), read once and filled by draws.
   - `?a` is one tree and `?a...` any number of children. `fill(a=…)` fills a hole by its name.
   - **A typed hole, `?a:Int`,** is filled by the generator's own `make(sort)`. What a sort means is the
     generator's: a rule of its grammar (`expr`, `test`) or a type it tracks (`Int`, `Bool`). So
     `(? ?c:Bool ?a:Int ?b:Int)` states the types that a generator of typed programs must meet, and a
     call's `?args...` is given a list made to the callee's signature, arity and all.
   - Holes are made from left to right, so a stream of choices reads in the order of the source.
   - A hole left unfilled, a value for no hole, and a value that isn't a tree are errors: a generator's
     slip stops the run, and doesn't become a program that fails to parse.
   - A leaf's kind comes from its spelling, as Julia shows it (`3`, `5.0e-5`, `true`); any other is
     written out (`'a'::Char`).

   The forms the generators need beyond #748's, and what their round trip found:
   - **Layout, drawn:** a block's separators (a line or `;`), and `in`, `=` or `∈` in a `for`.
   - **Part of the tree:** the top level's `;` (`toplevel-;`), and a block in brackets (`block-p`).
   - **`begin` in an index is the first index,** in brackets too: a block there has no source.
   - **`+(a)` is a prefix call,** where `*(a)` is a call. The printer refuses `(call + a)`.
   - **Operators that join:** `-%(x)` (`-%` is an operator since 1.14), and `a<|(b)` in a chain.
   - **What follows a number:** `0x`, `3e` and `3f0` aren't juxtapositions: `0(x)`.
   - **An assignment as a condition** is bracketed: `if (x = a)`.
   - **What a `for` iterates over** binds tighter than a comparison: `for i in (a < b)`.
4. **The generators move:** #751 (`gen_m4_program`), #750 (`gen_m5_run_program`) and #752
   (`gen_def_run_program`), so `difftest.py` depends on `jtree.py`. Each changed its seed's cases, which
   is expected (spill 025), and was compared with the old one over 5000 programs parsed by JuliaSyntax:
   no head and no operator was lost. What moving them showed:
   - **Compare shapes, not only heads and operators.** The first version bracketed every comparison
     inside another, so chains of four or more operands were gone (from about 700 of 5000 M4 programs) while
     every head was still there. In the old text such an operand joined the chain (`a < b == c`). Now
     it mostly does in the tree: 578 of 5000 M4 programs have such a chain, and 619 of M5's.
   - **Syntax errors go:** 44 in 5000 of M5's old programs didn't parse (`0x`, `if x = 1`). Every
     program now reads back as the tree it was printed from.
   - **A promise about a program is one about its tree,** so `difftest_test.py` checks it there: no
     definition recurses, every `while` has its bound at the root of its condition, and chains grow long.
   - **Typed holes raise the yield:** `gen_def_run_program` tracks sorts, and the programs that end in
     a value went from 11% to 62%. One expression in 16 is of any sort, which keeps `MethodError`s.

Later:
- a `.tree` reader in verne's syntax matchers (#69, #70 need one);
- an IR oracle operation returning `print_ir` text, when #353 or #745 needs one.
