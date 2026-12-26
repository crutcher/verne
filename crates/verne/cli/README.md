# cli: the command line's core

What `verne FILE` does with a source file (#291): parse it as JuliaSyntax's `parse!` does
(`syntax::validate::parse_validated`), build its `Expr` (`ast::to_expr`), and run it from no globals
through lowering (`lower::run::run_program`, #335): each top-level statement lowered and run by
`eval_ir` in turn, as Julia's `include` runs a file. `interpret` returns how the run ended and appends what the program prints; it is
proved equal to `specs/Lib.antt`. The [`verne`](verne) binary reads the file and writes what this
gives.

**Use it when** you need a source file's outcome and output as `verne` gives them: a test, a REPL
(later), another front end.

**Not for** a program's parts: `syntax`, `ast`, `lower` and `eval` each offer theirs.

## What it offers

| Item | Contract |
|---|---|
| `interpret(src, out)` | `specs.interpret src`: `TooLarge` for a source of 2^60 bytes or more (the parser's bound); if a diagnostic is an error, the top-level statements before the first that holds an error node run, as Julia's `include` runs them (#315), and then `SyntaxError`, unless one of them ends otherwise (`before_error`, `partial`, `settle`); with no `Expr`, `SyntaxError`; else how `run_program` with fuel `FUEL` ends it (`lowered`). The output, what the run writes to stdout, is appended to `out`. |
| `interpret_line(src, out, line)` | `interpret`, and `line` the line of the top-level statement that stopped the run, if one did (`specs.run_line`, #360): what `julia FILE` prints after an uncaught error, a syntax error or a lowering error, `in expression starting at FILE:LINE`. `interpret` calls it. It is `interpret_trace(src, trace, line)`, which gives everything the run did, in order (`specs.run_trace`), split into what was printed and what was logged. `lines` reads the line off the parse: the top-level statements (`top_stmts`), a node's first byte (`first_byte`), and a byte's line (`line_at`), each equal to `specs/Lines.antt`. |
| `Root`, `interpret_trace_by(root, …)`, `interpret_line_by(root, …)`, `interpret_deep(root, src)` | The evaluator that runs the program (#921, #1566): `Root::Recursion`, the recursive `eval_ir` (the default: `interpret`, `interpret_line` and `interpret_trace` use it), or `Root::Machine`, the machine, whose waiting callers are data on the heap. Each `_by` function has its namesake's contract whichever runs: `lowered` calls lower's `run_program_from_by` from `base_process`, which has `run_program_at_from`'s contract for both, by eval's `lemmas/Agree.antt` (the two evaluators agree exactly). `interpret_deep` is `interpret_line_by` on a thread with a 1 GiB stack, for a checker outside the session; `tests/conformance/run_check` runs every program by both roots. |
| `base_process()`, `prelude_text::PRELUDE` | The process every program starts from (`specs.base_process`, #2065): the small prelude, Base's methods as rc1's Julia source (`prelude/`, its README), parsed and run as Base's by lower's `base_source::run_base`, then Base sealed; a new process if the text doesn't parse. `PRELUDE` is generated from `prelude/base/*.jl` by `tools/typescript/src/prelude.ts`, which also checks each block against rc1's lines (`--check`). It adds about 0.3 ms to a run's start today, for one method. |
| `render_logs(path, src, logs, out)`, `render_log` | What the run logged (#367): lowering's soft-scope warnings, which `interpret_line` returns in order (`specs.run_logs`), rendered as Julia 1.14's console logger renders them for `julia FILE` (`specs.render_log`: `┌ Warning: Assignment to ...`, then `└ @ FILE:LINE`, the line of the name's first assignment in its block). `verne` writes each to stderr where it happened among stdout's writes, and `stderr_report`'s bytes last. `verne` names the file by its resolved path, as Julia does (`paths::resolve`, #487). |
| `stderr_report(path, src, ending, line, out)`, `exit_code(ending)` | The default binding (#367): every byte `verne FILE` writes to stderr after the program's output (`specs.stderr_report`: nothing when the run finishes; `ERROR: LoadError: `, `report`'s text, the body Julia writes before its stack trace (`report_body`, #642: an ambiguity's candidates, each with `@ Main FILE:LINE` from its definition's site (`candidate_lines`), and its fix; `UndefVarError`'s suggestion; a `MethodError`'s "The function `f` exists…", then, when eval's `Candidates` lists the call, Base's closest candidates by Julia's score (`base_closest`, from eval's `Candidates`, #1675, #1682), after Julia's hint for `+` of strings (`concat_hint`); a builtin type's "The type `T` exists… when trying to construct it" and Base's first three closest candidates, the same way (`construct_body`, #1649, #1682); a `DomainError`'s message, #940; an instance's `MethodError`, a closure named or "The object of type `T` exists…", with its closest candidates, #1661), then `in expression starting at FILE:LINE` when it stops (`stopped_report`); for a syntax error, `syntax_report`), and its exit status (`specs.exit_code`: 0 only when it finishes). `verne`'s main writes them and nothing else. |
| `report(ending, out)` | What follows `ERROR: LoadError: ` on the first line of `julia FILE`'s report of a run that stops (`specs.report`, #367): the exception's text (`render_uncaught`), `ParseError:`, or `syntax: ` and a lowering error's (`lowering_text`: Julia 1.14's text for each kind of scope error, a conflict naming its variable, #418; a foreign call's syntax error, rc1's `expand_ccall`'s or `cglobal`'s text by its code (`ccall_text`), or `@ccall`'s (`macro_text`), `foreign_text`, #2083). `verne` prints it, and the run conformance test compares it with Julia's line. |
| `render_uncaught(e, out)` | What follows `ERROR: LoadError: ` in `julia FILE`'s report of an uncaught exception (`specs.render_uncaught`, #367): a foreign call or global no environment binds (#2083), `not supported by verne yet: foreign call `f`` (`foreign global`, or `through a pointer`, `specs.foreign_entry`); a refusal at a site that names itself, `not supported by verne yet [R4]`, its code (#2544, `tests/refusals/registry.tsv`); Julia 1.14's text for `UndefVarError` (`` not defined in `Main` `` for a global, `` not defined in `Main.M` `` for a user module's, #2353, `not defined in local scope` for a local, #570), `DivideError`, `StackOverflowError`, `TypeError` (the non-`Bool` condition's type, base's `type_of`; and the general form, `in F, in CONTEXT, expected T, got a value of type U`, the context left out when there is none, #768), `InexactError` (the conversion, and the value as `show` writes it, an unsigned integer in hex, #1645; with the type first when the function isn't the type's name, `trunc(UInt32, -1)`, `inexact_to_text`, #1643), `InvalidCharError` and `CodePointError` (Julia's default `show`: `Base.InvalidCharError{Char}('\xff')`, the character as `repr` writes it, and `Base.CodePointError{UInt32}(0x00200000)`, eight hex digits: `invalid_char_text`, `code_point_text`, `hex8`, #1643), `DomainError` (the value, #940; its message is in `report_body`), `ArgumentError` (`ArgumentError: ` and its message, #2341), `OverflowError` (`OverflowError: ` and its message, #2612), `SystemError` (`SystemError: `, what failed, and the error number's text as glibc's `strerror` writes it, `strerror`, #2355), `StringIndexError` (the index, then the valid indices near it, each with its character as `escape_string` writes it, `"` escaped and `$` not, as `showerror` writes them: `string_index_text`, `nearby`, `nearby_at`, `escape_alone`, #1581), `BoundsError` (the collection, a range by its length and a string by its code units, `3-codeunit String` (#744), and the indices, each as `print` writes it, so a range of positions is `0:2`: `described`, `indices`) and `MethodError` (the function, `:` as `(::Colon)`, and the arguments' types: `function_name`, `arg_types`; a builtin type's too, `no_method_line`, #1649; an instance's, `(::T)` for the function, or `objects of type T are not callable.` when its type has no methods and isn't a function's, #1661; any other value's, with rc1's hints for an array (a range) and a number, `instance_body`, #1801). `verne` prints it. |
| `paths::shown(tags, path)` | The path a location line shows (#487, `specs/Paths.antt`): Julia writes the stack frame's and the warning's location with the home directory as `~` (`contractuser`). `tags` is what the binary's walk over the path's prefixes found (`~` for the one that is `HOME`, by device and inode; empty for the others; it ends where a prefix doesn't exist). `stderr_report` and `syntax_report` take both paths: `full` for `in expression starting at` and `# Error @`, `shown` for the frame; `render_logs` takes `shown`. Julia's `~user` form is #572. |
| `paths::resolve(cwd, p)`, `paths::normal(p)` | The path `julia FILE` opens and names a file by (#487, `specs/Paths.antt`): Julia's `abspath`, `p` joined to the working directory and normalized as `normpath` does (empty and `.` segments dropped, `..` popping the segment before it, a trailing `/` kept for a path in directory form). `none` when `p` is relative and the working directory is unknown. Checked against Julia by `difftest cli abspath`. |
| `session::open(args, cwd, tags, read)`, `session::step_to(n, stage, teller)`, `session::Teller`, `session::step(n, stage)`, `session::wanted_file(args, cwd)`, `session::Effect` | The pseudo-main (#313, `specs/Session.antt`), given a little at a time (#921): `open` is a `Stage` with all of `ss.session` left to do, and `step_to(n, stage, teller)` tells the host's binding, a `Teller`, the next effects as they happen and gives the stage with the rest; its contract (`ss.Gave`) says that what the binding was told (a left fold of its `tell_one`, Writer's `tell` into any state), then what the stage has left, is what was left. On the machine a step runs up to `n` moves and stops after the first that makes an event; on the recursion a step is one top-level statement, but each step of it tells its effects as it ends (lower's `advance_to`, through `Telling`, eval's `Observer`); so on either, each write comes before the program's next step. `step(n, stage)` is `step_to` through the collecting binding, `Vec<Effect>`: the next effects, then the stage (`ss.left_of stage ≡ result.0 ++ ss.left result.1`). Together they are every effect of `verne [OPTION] FILE` (`Write(fd, bytes)`, `Exit(status)`), from its arguments, the working directory, and what reading the file gave. One option may come before the file (#1566): `--machine` runs the program by the machine, `--recursion` (the default) by the recursion, and `--help` or `-h` writes the usage and a line for each option to fd 1 and exits 0 (`ss.help`). The option that chooses the evaluator is in the spec only as where the file is (`ss.file_at`): the effects are the same whichever runs. Then: the usage error (`ERROR: usage: verne [--machine \| --recursion] FILE`), a path that isn't UTF-8, a relative path with no known working directory, a read that failed, or the run (`ran`: what the run did, in order, each `print` one write to fd 1 and each log record, rendered, one to fd 2 (`effects_of`, #957); then `stderr_report` to fd 2, and `exit_code`). It does no IO. `wanted_file` is the one file it reads, by its resolved path, which every report names. The binary's `main` only reads the arguments and that file, and performs each effect as `step_to` tells it (`perform`, through its `Writes` binding); `tools/typescript/src/binary_check.ts` checks the binary against the conformance programs. |
| `parse_error_text(src, file, found, out)` | A `ParseError`'s text, as JuliaSyntax's `showerror` writes it (`specs.parse_error_text`, #533): `ParseError:`, then the diagnostics up to the first error, each as `report::show_diagnostic` renders it. Layer 3 of #533 makes `verne` print it. |
| `syntax_report(path, src, out)`, `err_byte(nodes)` | A syntax error's report after `ERROR: LoadError: ` (`specs.syntax_report`, #533): `parse_error_text` of the parse, the file named by its path, then the stack frame `Stacktrace:` / ` [1] top-level scope` / `   @ FILE:LINE:COLUMN` (`frame`). Both the frame and `in expression starting at` are at the error node Julia's hook lifts in place of its statement: the first in the pre-order of 1.14's `Syntax` tree (`err_byte`, #569), which drops trivia and moves trailing `parameters` (`_reorder_parameters!`): to second place in a `call`, `dotcall`, `macrocall`, `ref` or `curly`, a call's final `do` set aside, and to the front of a `tuple`, `vect` or `braces`, several of them latest first. An infix call's operator also changes places with its left side in that tree; that matters only when the operator is an error, and isn't modeled. The frame's column counts bytes. `err_line` is that node's line. |
| `report` (module) | The rendering (`specs/Report.antt`): `show_diagnostic` (`# Error @ FILE:LINE:COLUMN`, then `highlight`), `highlight` (the source with one line of context before, and a marker line: `marker_under` for a range on one line, `marker_open` and `marker_close` for one over several, `⋮` for more than two lines between), the line and column (`line_start`, `line_end`, `column`), the marker's indent (`indent`, `push_hash_indent`), its width (`marker_width`: `textwidth`, a tab 4 more), `stretch` (a range ending inside a character takes all of it), `piece`, `shown_count` and `show_joined`. |
| `Ending` | `Ran(Outcome)`, `SyntaxError`, `TooLarge`, `LoweringError` (Julia's `syntax:` error, from lowering), `RanOut` (a statement out of fuel) (`specs.Ending`). |
| (limits) | The parser's nesting bound (#108) and the evaluator's fuel (steps a statement) are the `cli` `Semantics` profile's (`semantics::profile::cli()`, #1688), in [`semantics`](../semantics) (RFC 12), and so is the default evaluator, when no option chooses one (the recursion): 400,000 (#1254) and 2^62, which no run spends (#921). So a program that never ends doesn't return from `interpret`, and a test that may meet one runs it through `lower::run` with a fuel of its own; `verne` runs it until it is stopped, writing as it goes (`session::step`). |

## Specs

| File | What it defines |
|---|---|
| [`Report.antt`](specs/Report.antt) | A syntax error's report (#533), as JuliaSyntax renders a `ParseError` (`showerror`, `show_diagnostic`, `source_location`, `source_line_range`, `highlight`, `_print_marker_line`), without colour; byte positions from 0, ranges half-open. |
| [`Lines.antt`](specs/Lines.antt) | A top-level statement's line (#360): `roots`, `stmts`, `top_stmts`, `first_byte`, `newlines`, `line_at`, `stmt_line`. |
| [`Lib.antt`](specs/Lib.antt) | `Ending`, `depth`, `fuel`, `has_error` (syntax's, re-exported, #1209); for a syntax error, `error_head`, `first_error`, `child_with` and `before_error` (the root's children before the one that holds the first error node, under the root); `stdout_of`, `ending_of` and `lowered` (an `Expr` run through lowering); `Prepared` (what a source gives to run, and what the report of its end needs), `ending_at` and `line_from`; and the layers `validated` (the parse), `finish` (an `Expr` run), `settle`, `partial` and `salvage` (the statements before an error run), `after` (the parse's ending) and `interpret`. The layers are `unfoldable`: tactics don't see inside them, so a proof steps through them with the equations of `proofs/Run.antt` and never expands the parser's spec. |

## How it is checked

- **Proofs:** `interpret` is proved equal to `specs.interpret`, its ending and its output, through
  the layer equations in `proofs/Run.antt`. Four planted bugs were refused: a warning taken for an
  error, a size bound off by one, no `Expr` taken for too large, and another parser depth. Four more
  in the statements before an error: an exception taken for the syntax error, the child's start
  excluded, the first node skipped, and the root given one node too many. `proofs/Before.antt` holds
  the loops' steps and the kept tree's bound (`before-span`). Running through lowering (#335): four
  planted bugs were refused (stderr's writes taken as output, a lowering error as a syntax error,
  running out of fuel before a syntax error taken as the syntax error, and another fuel). 300,000
  statements run in 5 s.
- **A statement's line** (#360): `lines` and `interpret_line` are proved equal to the spec
  (`proofs/Lines.antt`, `proofs/Run.antt`), the latter with lower's exported `run_program_at-run`.
  Five planted bugs were refused (a newline counted twice, an inner node's bytes counted, the
  statements off by one twice, the stopping statement off by one). `src/tests.rt` checks five
  programs' lines, which `verne` prints as Julia 1.14 does. A syntax error's line (`err_line`): the
  statement holding the first error node, unless a statement before it stopped the run; three more
  planted bugs were refused (the search from the root, the error's line preferred, a byte too many),
  and seven programs' lines (syntax and lowering errors among them) agree with Julia 1.14.
- **A syntax error's report** (#533): `report` and `parse_error_text` are proved equal to
  `specs/Report.antt` (`proofs/Report.antt`). Planted bugs refused: the marker's indent keeping its
  first character, `╙` drawn as `└`, `stretch` stopping short, the ⋮ threshold off by one, and a false
  bound on `line_start`. The spec is checked against Julia by `tools/typescript/src/difftest.ts cli` (the driver
  [`driver`](driver)): 20,000 cases of text dense in what the report draws (tabs, wide and combining
  characters, ranges over several lines, errors at the end) and 5,000 of Julia-shaped text all agree.
  Dropping the context line in both spec and code fails 99 of 300.
- **A syntax error's whole stderr** (#533): `syntax_report`, `err_byte` and `frame` are proved
  (`proofs/Syntax.antt`); planted bugs refused: the greatest byte for the least, the column one short.
  `tests/conformance/syntax_errors` holds ten programs with all that `julia FILE` writes to stderr
  (`.err`), which `verne`'s `render_logs` and `stderr_report` match byte for byte; changing the
  frame's text in spec, code and proof together, which the proofs allow, failed all nine there then
  (the tenth, `parameters_first`, came with #569). `tools/typescript/src/difftest.ts
  cli --only stderr`: 15,000 programs (seeds 1 to 5) agree, those verne refuses before the error aside.
  `src/tests.rt`'s `a_syntax_error_reports_as_julias` checks one report.
- **The lifted error, in Julia's tree** (#569): `first_err` walks a node's kept children (`kids`) in
  `order`, as `_reorder_parameters!` leaves them; `proofs/Lift.antt` answers the steps. Planted bugs
  refused: the callee after the parameters, and false conclusions in three of its lemmas. Calls that
  keep their parameters, in spec and code together, fail `a_lifted_error_follows_julias_tree`, which
  is `syntax_errors/parameters_first.jl` (the first diagnostic on line 2, the lifted error on line 4).
  `difftest cli --only stderr` generates `;;` and `; k = ` again: 9,000 programs (seeds 1, 569 and
  5690) agree.
- **Tests:** through [`verne`](verne) and the conformance programs (#292). Its parts are each
  difftested against Julia (`syntax`, `ast`, `eval`, `lower`).

## Pitfalls

- **The error node isn't the first error diagnostic.** Julia's frame and `in expression starting at`
  are at the error node it lifts, which can start before the diagnostic (an unterminated string's node
  starts at the quote) or after it (the whitespace before a token). And the node is the first in the
  `Expr`-shaped tree, where a call's `parameters` go first: until `ast` reorders them (#296), a later
  error inside `parameters` is a known difference.
- **Julia 1.14.0-rc1 fails an assertion on a file whose first byte is `)` or `]`** (#537), where verne
  reports the `ParseError`.

- **Julia's `source[p:q]` takes whole characters.** A diagnostic can end inside one (an invalid
  escape `\😀`), and `prevind`/`nextind` round to its end. The spec's `stretch` does the same; the
  difftest found it (`tests/difftest/cli/regressions.txt`).

- **`grind` expands a spec it can see into, and the parser's is large.** A proof that mentions
  `v.validate (p.parse_all ..)` stops at `grind`'s term limit, even under `only`, if a hypothesis in
  reach holds that term. Keep such facts out of `grind`: build the step from paths (`ap`, `∙`), as
  `proofs/Run.antt`'s `parsed` does, and make spec layers `unfoldable`.
