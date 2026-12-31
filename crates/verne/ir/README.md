# ir: Verne's IR, Julia's untyped lowered CodeInfo

The form that M5's lowering produces (#333, under #24). Its interpreter runs it embedded as [`xir`](../xir)'s
`XCode`. As #102's spike
chose, it is a model of Julia's untyped lowered `CodeInfo`: a flat list of statements, 1-based,
where statement *i* defines `SSAValue(i)`; jumps to statement indices; slots for arguments and
locals; and atomic operands only. `IRCode` (Phi nodes, basic blocks, types) is a later form.

**Use it when** you build, check or run lowered code: `CodeInfo` and its parts, and
`well_formed(ci)`.

**Not for** the syntax tree, which is [`ast`](../ast)'s `Expr`, or values, which are
[`base`](../base)'s.

## What it offers

| Item | What it is |
|---|---|
| `Operand` | `Slot(n)` (`SlotNumber`, from 1), `Ssa(i)` (`SSAValue`, from 1), `Global(module, name)` (`GlobalRef`; the module `Main`, `Base`, `Core`, or `User(k)`, a module the program made, by its index in the process, #2353), `Literal(value)`. |
| `Target`, `Rhs` | An assignment's left side (a slot or a global) and its value (a call's, or an operand's). |
| `Stmt` | `Call` (callee first), `Atom` (an operand read into SSA, as `%5 = x`), `Assign`, `Goto`, `GotoIfNot`, `Ret`, `Unreachable` (a `ReturnNode` with no value), `Newvar`, `Isdefined`; and, for definitions (#654), `DeclareFunction(name)`, `DefineMethod(name, argument-type operands, static-parameter operands, body)` and `LatestWorld`, as 1.14's `Core.define_method` and `latestworld`, a method's body an index into the bodies the code comes with; a `DefineMethod` with no name (Julia's `nothing`) has the callee's type as its first operand, as a closure's method is defined (#1578). A method's static parameters (#1236) are the operands whose values are its `where`'s `TypeVar`s, 1.14's `svec(svec(types…), svec(tvars…), line)` (none for a method without a `where`; `Show` writes them as ` where {%3, %4}`), and `StaticParam(k)`, 1.14's `Expr(:static_parameter, k)`, is the running method's `k`th (from 1), as its call pinned it: a statement with a value (`static_parameter 1`); `well_formed` asks only `1 ≤ k`, since `CodeInfo` doesn't count them. A `try`'s statements (#2091; 1.14's `EnterNode`, `:leave`, `:pop_exception` and `:the_exception`, the design page of #2726): `Enter(l)` (`enter #6`) installs a handler whose catch block starts at statement `l`, a jump's target, and has a value, the token the others name it by; `Leave(hs)` (`leave %6, %4`) removes the handlers of the `Enter`s it names, innermost first; `PopException(h)` (`pop_exception %4`) cuts the exceptions being handled back to `h`'s; `TheException` (`the_exception`) is the newest exception being handled, a value. `well_formed` asks that `l` is a statement and that each operand of `Leave` and `PopException` is an earlier `Enter`'s value that dominates it (`handler_ok`); for dominance, an `Enter` has two edges, to the next statement and to its catch block. A `DefineMethod`'s operands, both lists, are checked as a call's. `DeclareType(name, supertype operand)` (#740) is an abstract type's declaration, 1.14's `Core._abstracttype`, `_setsuper!`, `_typebody!` and `declare_const` in one; `DeclareStruct(name, supertype operand, mutable, field names, field-type operands, parameter operands, ninit)` a struct's, 1.14's `resolve_typegroup` over its `svec`s and `declare_const`; `ninit` is the minimum number of fields initialized by the constructors (#4015). `NewStruct(operands)`, Julia's `new(T, args…)`, has a value. `DeclareConst(name, operand)` (#1867) is 1.14's `Core.declare_const(Main, :x, v)`: the name bound in Main as a constant to the operand's value; it has no value. A struct whose field types name it (#1008) is declared in two steps, its declaration the binder those field types refer to: `ReserveStruct(name, supertype operand, mutable, field names, ninit)`, 1.14's `Core._structtype` and `_setsuper!`, has the new type as its value, its field types not set and its name not bound; `FillStruct(type operand, field-type operands)`, 1.14's `_typebody!` and `declare_const`, sets them and binds the name (or, the same struct defined before, keeps the old type, as `_equiv_typedef` does: eval's `redefined`); it has no value. A foreign call (#2083) is `ForeignCall(foreign, operands)`, 1.14's `foreigncall`, which `ccall` lowers to: its static parts (`Foreign`: the entry's name, or `None` for a computed pointer; the calling convention's name; `@ccall`'s effects and `gc_safe`; `nreq`, the arguments before a C vararg's; and how many arguments it passes), then its operands, each an argument: the library's or the pointer's (a literal `nothing` for neither), the return type's, the argument types', the arguments' and the GC roots'. Julia keeps the return type and the argument types as `static_eval` expressions; Verne holds them as operands that lowering evaluates. `ForeignGlobal(entry, operand)` is `foreignglobal`, which `cglobal` lowers to. Both have a value. Neither is the evaluator's: a foreign call is a binding of Verne's environment (#2473), and none binds an entry yet, so `eval` refuses each, naming the entry. |
| `CodeInfo` | `code`, `slotnames` (arguments first), `nargs`, and `site`: where its method is defined, its definition's first byte, for a method of Base's source from 2^60 on (#642, #2911; none for a top-level thunk). |
| `well_formed(ci)` | Equal to `specs.well_formed`: the arguments among the slots; at least one statement; every slot in range; every jump to a statement; every `SSAValue` of an earlier statement that has a value (a call, an atom or `isdefined`) and dominates the use; every argument (of a call, a branch, a return or an assignment) not a global of `Main`, which may be undefined and so is read by an `atom` statement of its own, as JuliaLowering's `is_valid_ir_argument` requires (#345; so an argument's read throws only for an undefined slot, as in Julia); every call with a callee, an argument like the others: a global of `Main` callee is read into a statement of its own first, as 1.14 does (`call_ok`, #667); and the last statement a terminator (`goto`, `return` or `unreachable`), so control can't run off the end. |

## The labelled form

`linear` holds what lowering emits before its statements are numbered (#335), as JuliaLowering's
linear IR: `Linear`, a list of `Item`s, each a statement (`LStmt`, `ir`'s with a label as a jump's
target) with the temporary id that names its value, or a `Label`, which names the next statement.
Operands (`LOperand`) name an earlier statement's value by its temporary. `renumber(l)` makes
`CodeInfo`, equal to `specs/Linear.antt`'s `renumber`: `tables` records each temporary's statement
index and each label's next statement in `Vec`s indexed by id (ids come from counters, `temps` and
`labels`), and `stmts` rewrites the statements, dropping the labels; so it is linear in the code's
length. `numbered(l)` (`specs.numbered`, #336) says when `renumber` maps the code faithfully: statement `i`
(from 0) is temporary `i`, so it becomes `SSAValue(i + 1)`; every temporary an operand uses is below the
count (one past it, `renumber` would send to statement 0); and each label is placed once. `lower`'s
tests check it on every generated program; it is the premise of #336's bridge from `renumber`'s code
to the labelled code. A definition's statements (#656) are `LStmt`'s too: `DeclareFunction`, `DefineMethod` (its types' operands numbered like any), `LatestWorld`, `DeclareType` and `DeclareStruct` (#740), `DeclareConst` (#1867), `ReserveStruct` and `FillStruct` (#1008), `ForeignCall` and `ForeignGlobal` (#2083), `StaticParam` (#1236), and a `try`'s `Enter` (its catch block's label, renumbered as a jump's), `Leave`, `PopException` and `TheException` (#2091).

### What dominance means (`lemmas/Dominance.antt`, #364)

`specs.dominates code j i` is defined by the passes that `avoiding` runs, an algorithm. #364 proves it
means what SPEC.md says, against `specs.Reach code j q`: statement `q` is reached from the entry
(statement 1) along `specs.follows`' edges without passing `j`.

| Lemma | Says |
|---|---|
| `avoiding-sound` | Every mark of `avoiding code j` is reached so (`Sound`: `mark`, `spread`, `pass` and `passes` keep the marks so). |
| `avoiding-complete` | Every statement so reached is marked. The marks only grow (`Sub`); a pass that changes them adds one (`trues`, `sub-eq`), so as many passes as statements reach a fixed point (`passes-fixed`); a fixed point is closed under the edges (`pass-covers`, `fixed-closed`); so every reached statement is marked, by induction on the path (`reach-marked`). |
| `dominates-no-path`, `no-path-dominates` | Together: for a statement `i` (`1 ≤ i`), `dominates code j i ≡ true` exactly when no path reaches `i` without passing `j`. |

### Exported lemmas (`lemmas/Renumber.antt`, #336)

For lowering's proofs, which read a node's meaning off the numbered code that `eval_ir` runs:
`Rattle.ir.specs.Lemmas.Renumber`.

| Lemma | Says |
|---|---|
| `stmts-append` | A segment of items becomes a segment of statements: `stmts` distributes over `++`. |
| `ordered-temps` | In `ordered` code, temporary `t` (below the count) is statement `t + 1`. |
| `ordered-labels` | In `ordered` code, a label placed after `pre` is statement `count pre + 1`. |
| `stmts-length`, `stmts-at`, `count-append` | One statement per item that isn't a label; the statement after `xs` is the next item's; `count` over `++`. |
| `numbered-ordered` | `numbered` code is `ordered` (`ordered` is `numbered` without the uses' check, which the refinement doesn't rely on). |
| `ordered-temp`, `ordered-count` | In ordered code, an item after `xs` has temporary `count xs`, and the counter is the statements' count. |
| `scan-append`, `scan-unplaced`, `scan-labels-length`, `ordered-once`, `scan-temps` | Their steps: the tables over two segments; an unplaced label's entry; the table's length; a label placed once; the temporaries' table from statement `k` on. |

### `well_formed` in parts (`lemmas/WellFormed.antt`, #2035)

What a producer of code proves of each statement, a part of `well_formed` at a time:
`Rattle.ir.specs.Lemmas.WellFormed`.

| Definition | Says |
|---|---|
| `stmt_args`, `stmts_args`, `all_is_arg` | The operands `stmt_ok` asks `arg_ok` of are arguments (`is_arg`: none a global of `Main` or of a user module), and a call has a callee. Lowering proves it of all its code (`lower`'s `lower-args`). |
| `stmt_slots`, `stmts_slots`, `op_slots`, `ops_slots`, `rhs_slots` | A statement's slots, operands, targets and `newvar`'s, are among `n` (`slot_ok`). Lowering proves it given its tree's slots in range (`lower`'s `lower-slots`). |
| `stmt_labels`, `stmts_labels` | A jump's label is among the code's statements (`label_ok`). Lowering proves it with fewer than `top` labels (`lower`'s `lower-labels`); renumbering's `scan-placed` gives a placed label's index. |
| `ends_ok`, `ends-snoc` | The code has a statement and its last is a terminator; code that ends with one has it. Lowering proves it (`lower`'s `lower-ends`). |

### Dominance from a closed region (`lemmas/Region.antt`, #2035)

How a producer of code proves that a use is dominated without computing `avoiding`:
`Rattle.ir.specs.Lemmas.Region`.

| Lemma | Says |
|---|---|
| `region-dominates` | Take a set `D` of statements without the entry, where every edge into `D` comes from `D` or from `j` (`Closed`). Then `j` dominates each statement of `D`: a path that avoids `j` never enters `D` (`reach-outside`). |
| `slice-dominates`, `slice-dominates-lin` | In labelled code split as `pre`, `j`'s item, `ys`, `post`, where no jump of `pre` or `post` is to a label `ys` places (`jumps`), `j`'s statement dominates each of `ys`'s. A label `ys` doesn't place is outside `ys`'s statements (`resolve-out`). |
| `follows-cases`, `jumps_to`, `ljump`, `jumps`, `jumps-to` | An edge falls through or jumps; a labelled jump's label has a property; items whose jumps' labels have it jump only where such labels are placed. |
| `get-left`, `get-right` | An index into `xs ++ ys`, in `xs` or past it. |

## Basic blocks

`blocks` cuts the statements into basic blocks as Julia 1.14's `Compiler.compute_basic_blocks`
does (#355, `specs/Blocks.antt`): a block starts at statement 1, at each jump's target, and after
each `goto`, `gotoifnot`, `return` or `unreachable`, and runs to the statement before the next start. An
`enter` is a block of its own, its catch block starts at its target, and a `leave` ends a block (#2091).
`leaders(code)` marks the starts, `starts(code)` lists them, and `block_ranges(code)` gives each
block's first and last statement (Julia's `StmtRange`), each equal to its spec.
`proofs/Blocks.antt`'s `blocks-partition` proves that the blocks of code with a statement are its
statements, each once, in order. The edges are Julia's `CFG`'s: `block_for(starts, i)` is the
block statement `i` is in; `succs(code)` gives each block's successors by its last statement (none
after a return; a `goto`'s target's block; a branch's target's block, unless it is the next block,
then the next block; an `enter`'s catch block's, then the next block; otherwise the next block, if any), in
Julia's order; and `preds(code)` gives each block's predecessors: 0, the entry's virtual one, for block 1,
then each block that has it as a successor, in order, with 0 again after an `enter`'s block for its catch
block (`catches(code)`, the edge from outside the function that Julia adds there; quadratic in the
blocks).

## Dominance

Statement *j* dominates statement *i* when every path from the entry (statement 1) to *i* passes
*j*. `avoiding(code, j)` marks the statements that the entry reaches without passing *j*, by passes
over the code that spread each mark along its edges (to the next statement, and to a jump's
target); *j* dominates *i* when *i* is unmarked. The spec (`specs.avoiding`) runs as many passes as
there are statements, enough for the fixed point; the code stops at the first pass that marks
nothing new, which `proofs/Dominance.antt`'s `fixed` shows gives the same marks. Each SSA use costs
a few passes over the code, so a check is about quadratic in its length.

A use in code that can't be reached is dominated by anything, as in Julia.

**Not yet** (#333's checklist): a proof that the passes compute dominance over paths (the spec says
it as an algorithm); and a printer in `CodeInfo`'s style. `method`, `EnterNode` and `new` come with M6, M7 and
M10.

## How it is checked

- **Basic blocks** (#355): `leaders`, `starts` and `block_ranges` are proved equal to the spec
  (their loops in `proofs/BlockLoops.antt`), and the blocks proved a partition. Four planted bugs
  were refused (a start unmarked, a return's next start dropped, a branch's target taken as itself,
  the starts numbered from 0), and two false conclusions (the partition from statement 0, a block
  one statement short); for the edges, seven more (a start counted only before the statement, a
  branch to the next block kept, the last block given a next, a `goto` falling through, the entry's
  0 on block 0, predecessors numbered from 0, a block's first statement read as its last). Tests
  check five programs' ranges, and four programs' successors and predecessors, against Julia 1.14's
  `compute_basic_blocks`.
- **Proofs:** every function is proved equal to its spec. The checker's loop and the SSA bound
  past the code's end are proved in `proofs/Checks.antt`; dominance's passes, and the early stop, in
  `proofs/Dominance.antt`; `linear`'s loop of zeros in `proofs/Linear.antt`; the rest by the tactic.
  Five planted bugs in `linear` were refused: a label's index one short, statements not counted, a
  `goto` numbered from the temporaries, a temporary left unnumbered, and an extra statement. Thirteen planted bugs were refused (three for #345's argument rule): an SSA use of its
  own statement, a `goto` counted as having a value, a jump to statement 0, the terminator read from
  the first statement, a branch's second edge dropped, a `goto` spread to the next statement, the
  early stop inverted, the wrong mark read, the avoided statement marked; and a false `fixed`.
- **Tests:** `src/tests.rt` (`bazel test //crates/verne/ir:ir_test`) checks lowered code that is
  accepted, a branch and a loop among it, and ten ways to be out of range; and dominance: a value
  used where branches join, or after a loop that defines it, is refused, and on its own branch, or
  before the loop, accepted; and a `Main` global read by its own statement accepted, but refused as an
  argument, a return value, a condition or an assigned value. And `renumber` (with `expect`: the
  types have `PartialEq` and a `Show` in `CodeInfo`'s style, `_1`, `%3`, `Base.+(_1, 1)`): a labelled
  branch with its temporaries out of order is numbered as written by hand, and is well formed. The
  other tests' move to `expect` is #375.
- **Not checked:** against Julia. Nothing compares ir's shapes with Julia's yet: #335 proved lowering equal to `specs.lower`, not to JuliaLowering, and no difftest of IR shape exists (the corpus plan, #4010, asks whether one should).

## Pitfalls

None recorded yet.
