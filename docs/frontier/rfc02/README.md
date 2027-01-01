# RFC 02: what a running program is

The research of RFC 02 (crutcher/verne#921), with RFC 01 and 12. This branch, `rfc02/trunk`, is today's `main` plus the folders below and the crate `crates/verne/kernel`. It changes no file of
`main`, so `main` is merged into it as it moves. Finished pieces go up as pull requests of their own, in Float.

**In short:** a definition of Julia 1.14.0-rc1 in AnTT, a proof checker, as a machine that makes one move after another; what is proved about it; and how
often it does what Julia does. For the results, each with where it stops, read [the claims](register/claims.md). For what's open, run
`bun docs/frontier/rfc02/register/check.ts --list open` in the root of the repository. To run something, start with the example below.

## What is sure, and what isn't

- **Proved** means that a theorem was checked by AnTT, or by Rattle's compiler, with no hole and no axiom. Nearly all theorems are about *the definition*: what it
  does with a given program, or that some other code does the same. **Nobody has proved that the definition is Julia.** That is compared, and only on the programs that were run.
- **Where a proof starts.** Nearly always at an *image*: the program and the part of `Base` that it reaches, lowered by Julia and written down as data by
  [a script that isn't proved](definition/tools/README.md). Only [from-text](from-text) starts at the bytes of a file, for 26 of 450 programs, and there the
  translation between Verne's lowerer and the definition is trusted.
- **Compared with Julia** means: the same program ran in Julia 1.14.0-rc1, and it ended in the same way, with the same bytes on both output streams.

| Compared with Julia | As in Julia | Otherwise | Not comparable |
|---|---|---|---|
| This repository's conformance programs and the examples in `Base`'s documentation, 1,241 in all: 77 have no image, one is skipped, 1,163 ran, two of them [with a wrong reference](last-answer) (C20) | **714** | 5, none by a mistake that we know of: [why](yardstick/LOG.md#the-count-today) | 442 stop, and say why |
| 400 of Julia's own tests, by lot (C61) | **224** | 1, on purpose | 58 stop, 3 run out of moves, 114 have no whole image |

These counts are made by [an evaluator that isn't proved](evaluator). It gave AnTT's own answers for the 1,163 programs on the definition as it was before the 17 repairs
of 2026-12-26 (C23); on today's definition the two haven't been compared as a whole. The answers that we know to be wrong are the open rows in
[the findings](register/findings.md), most of them about types.

**Words.** The definition *stops* when it meets something that it doesn't cover, and says what; that is no answer, and isn't counted as a wrong one. An *engine*
(interpreter, compiled code) that meets something that it can't do *refuses*. A *move* is one statement of one thread. A *primitive* is what Julia does in C; a *row* is its code in the definition. The *world*
is the set of types, methods and globals that a program sees. In [kernel](kernel/LOG.md) and [front-end](front-end), which are older, an *image* is something
else: a snapshot of the whole of `Base`.

## A first example

It needs Linux on x86-64, Python 3, Julia 1.14.0-rc1, and [Rattle's checkout with its AnTT](../../TOOLCHAIN.md), but no Bazel and none of our files outside this
repository. From its root:

```sh
export RATTLE=$HOME/src/rattle                          # Rattle's checkout
export ANTT=$RATTLE/antt/target/release/antt            # its proof checker
export JULIA=$HOME/julia-1.14.0-rc1/bin/julia
work=$(mktemp -d)
cat > "$work/first.jl" <<'END'
t001() = (println("hello"); sum([1, 2, 3]))
t002() = [1, 2, 3][4]
END
python3 docs/frontier/rfc02/definition/tools/compare.py "$work/first.jl" "$work/out"
```

```
2 programs to run
2 programs ran: 2 as in rc1; 0 left out; the longest took 2135 moves
```

That took 40 s. Julia ran both functions, the script made an image of them, and AnTT ran the definition on it: the first prints and returns 6, the second throws a
`BoundsError`, in both. Add functions `t003()`, … of your own. This compares; it leaves no theorem. To check the proofs of the definition itself, which takes 14 s, see
[definition](definition/README.md). To turn a run into a theorem, or to count many programs, see [evaluator](evaluator/README.md); that needs Bazel once.

## The folders

Every folder with proofs has its own check. This runs them all and names what fails, with the time and the first message of each:

```bash
RATTLE=... ANTT=... EVAL_WORK=... bun check-folders.ts --cores 6 --out OUT      # all, about an hour
bun check-folders.ts float-sum index                                          # only these
```

**No change of `definition/` goes out before this ran on it.** A proof about one program rests on how the definition makes each step, also on what it
puts on the heap. Each folder gets one of these: checks, fails, time (no answer in the time given), needs Bazel, not run (with the reason). Only "fails" says
something against a proof, and only "checks" says something for one. For a folder that fails, repair it, or say at the top of its README what isn't proved any more.

| Folder | What it is | How sure |
|---|---|---|
| [definition](definition/ARCHITECTURE.md) | Julia without `Base`: a state of plain data, one move for one statement, and a table of primitives | with the guard against [omitted methods](definition/README.md#checking-a-method-choice) 660 of 1,163 programs match Julia, 223 stop, 277 have no image and three differ. Without it 731 matched ([that count](yardstick/LOG.md#the-joined-rules-on-the-same-1163-inputs)). Its [log](definition/LOG.md) has the tests that it was made with |
| [evaluator](evaluator) | Runs that definition as data, outside the proof checker, and says in some ten minutes what a change breaks or repairs (`count.ts`). Turns a program into a checked theorem about its run (`prove.ts`) | **not proved.** It gave AnTT's own answers on 1,163 programs (C23). The theorems that `prove.ts` states are checked by AnTT, each about one run from an image (C24) |
| [unknown-inputs](unknown-inputs) | Theorems about Julia functions for all inputs, straight from Julia's lowered code, and a script that writes the mechanical part | proved, for the 34 functions that one command does, also with new objects, arrays and throws, among them `gcd`, `lcm`, `reverse!`, `push!` and `_fill!` of `Base` (C41, C45); and for 20 of 21 more functions of `Base` that a lot chose. Without a line by hand, for methods drawn blind: [1 of 20](unknown-inputs/next-method), then after two general repairs [4 of 20 new ones](unknown-inputs/blind-20) (C60, C65) |
| [unknown-base](unknown-base) | The definition's own step on unknown numbers, unchanged: the run is split where the step has written a `Bool`, and one lemma stands for all primitives | proved, for `checked_abs`, `sign`, `checked_neg` and `div` of `Base` on every `Int64`; `checked_abs` differs from `abs` at one input. A second lemma covers a decision inside a primitive. 9 of 10 small functions drawn by lot, with answers written by hand (C85). No loops there. In [arrays](unknown-base/arrays), vectors of any length and content, by scripts: **3 of 20** array functions of `Base` that they had never seen, 10 of 20 that they were developed on, and 8 of 12 functions with a loop, with one induction for all (C88). Of 17 loops that they had never seen, 5, all with a loop body they knew. `any(p, A)` for every predicate that answers in a fixed number of moves and leaves nothing behind (C89). `sum(A)` is the ordinary sum modulo 2^64 at every length, and for any `f` and `op` the order of a reduction in blocks is stated; 0 of 3 held-out loop bodies (C90). For a `Vector{Float64}`, [a bound](unknown-base/arrays/float-sum) for the error of `sum(A)` in every order inside a block; that the compiler stays within these orders is proved for [two pieces of machine code](unknown-base/arrays/native-sum) of Julia 1.14.0-rc1 at `-O2` (C91, C95). [Machine code that adds in another order](unknown-base/arrays/fast-comparison) answers `sum(a) > t` as the definition does, for all inputs, and faster while the vector fits the caches (C100). [Six calls that make a new vector](unknown-base/new-arrays), such as `reverse(A)` and `diff(A)`, by hand (C92). [Binary search on an unsorted vector](unknown-base/searchsorted) (C93). Newer scripts prove [2 of 31](unknown-base/learned-loops) loops that they had never seen, both with a layout they knew (C94) |
| [yardstick](yardstick/LOG.md) | The 1,241 programs that the definition is measured on, how they're judged, and what stops them | ran; the tables are of 2026-12-26, today's count is at the end of the log |
| [julia-tests](julia-tests) | 400 of Julia's own tests, drawn by lot, on the definition: which are right, and what stops the others | ran: 224 right (one of them, J0262, by a look by hand), 58 stop and say why, 3 run out of moves, 114 have no whole image, one differs on purpose |
| [stackless](stackless) | An interpreter in Rattle with every call as data, under one contract that stays as it learns more | proved; covers very little so far |
| [extract](extract) | A script that writes the interpreter's primitives and their proofs from the definition | proved code for 127 of 352, for selected arguments; none of it changes the heap |
| [jump](jump) | The stackless interpreter goes into compiled loops and comes back with whole frames, under the same contract | proved, for two loops by hand; the rule for all others is ten lines |
| [loop-compiler](loop-compiler) | Compiled code for simple loops over `Int64`, that Verne's own evaluator can't be told from, also when it is paused at any point | proved, for thirteen loops, from the Julia source to the contract of the built Rattle code; the times there are of earlier, unproved code. For one of them, [a check at run time](loop-compiler/reuse) whether it may still be used after functions were replaced: proved, for a fixed table of changes |
| [same-state](same-state) | A program never misses an object that nothing leads to: one proof for the whole definition, written by a script | proved; an object whose address was asked for as digits is kept for good |
| [numbers](numbers) | When an object gets its number (`objectid`) and its address: only when a program asks, and what a program may count on then | proved: asked twice, the same answer, whatever any task does in between. That one allocation left out changes no answer is proved for one task's sequences of actions |
| [emit](emit) | A script that writes compiled code for a Julia function, with the proof that the interpreter may jump into it | proved for seven functions; two of them without a line by hand. And for four methods of `Base` as whole calls on their own, not yet installed in the interpreter |
| [second-method](second-method) | The same for a method whose operator no rule knows: a script runs the definition on unknown inputs and reads the facts off the run | proved for `>` and `*` on `Int64`, the second with no new line (C63). `x*x + 1`, which the interpreter doesn't have, gets a theorem and proved code as a function alone |
| [melt](melt) | A script that works out everything in the definition that doesn't depend on a method's inputs, and what is then left: for ten small methods that nobody called, no lookup of code, types or methods | ran, on `rfc02/engines-fast`; the script is **not proved.** With an unknown caller the last move doesn't melt (C64). Of 30 methods by lot, 15 melted blind and 19 after a repair, none of them a loop (C66). With a wider script 25 of 30 new ones do; most are short and straight, and one goes over a vector (C70) |
| [melt-main](melt-main) | The same for the evaluator that Verne ships: do methods melt from its own step, and is its answer still the same? | yes, for small examples: the translation of the whole step is proved right (C76), and skipping ahead with an accepted graph doesn't change the answer (C77). Four graphs fit states of real runs with the prelude loaded, one of them a loop over a vector of three (C82). Nothing is installed in Verne. An earlier version treats one statement at a time (C72) |
| [melt-proof](melt-proof) | The theorem that melted code does what the definition does, and a proved checker for each piece of it | proved, on `rfc02/engines-fast`: a driver that uses any graphs that the checker accepts gives the definition's states, counts of moves and pauses. The checker is also a Rattle program, proved equal; it accepts ten small methods, eight of them up to the last move. Its reader isn't proved, a program with two threads never gets a shortcut, and nothing follows for the code that `melt` counts (C69, C73, C74) |
| [melt-proved](melt-proved) | Do methods that nobody chose pass the proved checker? | yes, on `rfc02/engines-fast`: with one script, 25 of 30 methods by lot, drawn after the script was fixed. Each does every move but the last, on eight inputs. Many are short, and three of them throw on some input where Julia returns, because our image lacks methods (C80) |
| [melt-rattle](melt-rattle) | Can a script print a melted graph as a Rattle function, with the proof that it does what the graph does? | proved, in two ways. For eight small methods on numbers, the method itself as Rattle code on machine words (C78, C79). For all 25 methods of `melt-proved` and all ten examples, memory included, a function for the method's shape, which reads the graph and has it checked when it starts (C81); probably slow. Nothing timed |
| [melt-run](melt-run) | Can a running program use the proved functions, is it right at every stop, and faster? | yes, on `rfc02/engines-fast`: a guard in Rattle, proved, recognises the state and writes the new one back (C83); three programs are the same at 25,382 stops, and 1.14 to 1.34 times faster than our own, very slow interpreter without them (C84). Most of the rest goes into `write` |
| [melt-sink](melt-sink) | The same code with the changing words in registers and one jump a trip round the loop. It can still stop after any move with the exact state | ran, on `rfc02/engines-fast`; **not proved.** 8 counted instructions a trip for a sum, 633 before; a third slower than the plain loop, and no match for Julia at `-O2`, which finds the formula (C67) |
| [melt-base](melt-base) | What one whole call of melted code costs from outside, for 13 small functions of `Base`: find the method, check the state, compute, write the new state | ran, on `rfc02/engines-fast`; **not proved.** 94 to 501 ns against Julia's 2 to 3; four fifths of it for writing the state, twice. 21 to 33 ns if only what changes is written, which nothing reads yet (C71) |
| [base-theorems](base-theorems) | For six functions that Verne answers itself (`isdigit`, `iscntrl`, `isxdigit`, `!=`, `>`, `>=`): does Julia's own source give the same on Verne? | proved, for every argument that Verne has, on `main` at `df4811234` and `4f8831d69`. For `>` and `>=` with a named tuple the code of a refusal can differ. Not that Julia answers the same, and not for all six replaced at once (C75) |
| [redefine](redefine) | When compiled code for a call may stay after a new method is defined, and how it notices when not | proved for one call and any history of methods over a fixed list of types; the table that the check reads is filled beforehand, not by a running program (C68) |
| [from-text](from-text) | A theorem about what a Julia program prints, from the bytes of its file, through Verne's own parser and lowerer | proved for 26 of 450 programs tried; the translation between the lowerer and the definition is trusted |
| [reopen](reopen) | Open the failure of a Julia program on another machine, and walk back to the write that caused it | works on small programs; the states are the definition's, the debugger isn't proved |
| [needs](needs) | The seven things that RFC 02 wants from frames as data, each with a program, beside `main` and Julia; and five new uses tried small | runs with one command; several are theorems |
| [base-compiled](base-compiled) | 15 methods of `Base` on `Int64`, compiled, each with a theorem for all inputs; only the internal `_gcd` leaves some out, zero and the least `Int64` as its first (C37) | proved; about half of the hand-written lines are shared |
| [plain-rattle](plain-rattle) | Four Julia loops and two small functions as compiled Rattle functions that return exactly what the definition's run returns; a script wrote them | proved; faster than `julia -O1` on these four |
| [plain-gpu](plain-gpu) | Three of these functions as a map over an array on a graphics card, compared with Julia, including 100 million pairs for `gcds`; what a proof for the card must assume | the map is proved from stated assumptions; the card itself is tested, not proved |
| [fast-paths](fast-paths) | `main`'s hand-written operations on `Int64` against Julia's own code, for all inputs; powers only with a literal exponent from −2 to 3 | proved, 13 functions |
| [choosing](choosing) | When the choice of a method may be remembered | proved for the definition's own choice |
| [index](index) | Names, types and methods found in an index instead of a walk through the definition's lists, and the last choice of a method remembered | proved equal to the definition's own answers; no engine uses it yet |
| [tasks](tasks) | Julia's tasks, threads and waiting: what to settle before proving an engine, and what may follow a pause | an exact replay and the facts about switching are proved, and three mistakes found here are repaired in the definition; the recommendations are not |
| [returning-call](returning-call) | What a call that returns normally can change for its caller: the exception that is being handled | proved for a small model, which gives Julia's logs on 32 programs (C96) |
| [append-alias](append-alias) | `append!(a, b)` when `b` shares the storage of `a` | ran in Julia for 1 to 32 slots; proved for eight, in a model (C97) |
| [interrupts](interrupts) | Whether a recording can leave out when an interrupt came | proved for one program that it can't; Julia wasn't run (C98) |
| [table-return](table-return) | `Base.Math.table_unpack(::Int32)` never throws, as Julia's mark promises | proved, for this one function (C99) |
| [type-witnesses](type-witnesses) | Who is wrong where rc1 and the definition differ about `A <: B`: a value or a type in between for each of 30 pairs | ran: in 28 rc1 contradicts itself, in 2 it's right. The definition follows rc1's wrong yes in 4 of them today (F98, F113) |
| [last-answer](last-answer) | Two examples of the documentation that were counted as right because our script leaves `ans` at `nothing` | ran, on rc1 and rc2; C20 is corrected |
| [collection-laws](collection-laws) | When one sorted vector can stand for an unsorted one in both binary searches, and four limits of rules about collections that look right | proved: exactly at lengths 0, 1, 3, 7, …, for the two halvings; that Julia's searches are these is tested (C101) |
| [observable-exits](observable-exits) | What a faster program must keep besides the answer | proved of the definition for one pair of programs: no further input makes up for an interrupt that only one of them saw (C102). Five examples run on rc1 |
| [binding-time](binding-time) | When a name gets its value in rc2, through imports, old worlds and deletions | ran, on rc2 only (C103) |
| [method-order](method-order), [raw-characters](raw-characters) | Two methods whose choice depends on their order and on a deleted third; `ispunct` and `isletter` on malformed characters | ran, on rc1 (C32, F114) |
| [test-evidence](test-evidence) | Three ways in which a test that passes says less than it seems to | ran |
| [waiting](waiting) | What a task keeps while it waits for an answer from outside: an import that prints a warning, and a prompt that reads a line | proved from images that Julia made; rc1 and rc2 do the same |
| [own-lowering](own-lowering) | `Base`'s methods as Verne's own parser and lowerer make them, run in place of Julia's | counted: 47.6% of the statements taken; 1,877 of 1,897 methods that ran agree |
| [from-source](from-source) | Which functions of `Base` run on `main` today from Julia's own source, and what stops the others | ran at 814fab0cf: 42 of 243 agree with Julia, 201 are refused |
| [boot-load](boot-load) | Julia's own `boot.jl` and `essentials.jl`, loaded by the definition from the 333 names that Julia's C code sets up before it, and compared with Julia | ran and replayed as a theorem; what needs our own prelude doesn't work in that world yet |
| [walls](walls) | What gets slow in Verne's `main` as the library grows, measured with one command | ran, on made-up definitions |
| [floor](floor) | What runs while the first 29 files of Julia's `Base` load, name by name, with Julia's answers | measured on 1.14.0-rc1; not proved to be the smallest set |
| [transcribe](transcribe) | Rattle code whose contracts are about the definition's own functions | proved, 38 functions; a trial |
| [kernel](kernel/LOG.md) | Julia's own `Base` on a kernel in Rattle | runs all 204 test programs of its day (C7); **nothing proved** |
| [front-end](front-end) | Verne's own parser and lowerer before Julia's `Base`, on that kernel | measured: 541 of 1,008 examples refused, 380 agree; **nothing proved** |
| [prove-base](prove-base/CLAIM.md) | 22 functions of `Base`, proved from the code that Julia lowers | proved, over a small machine of its own |
| [walk](walk/LOG.md) | `verne walk`: backwards through a run, to the line that changed a value | tested; its crate stays on `rfc02/walk` until `main` has handlers |
| [lanes](lanes/LOG.md) | Blocks on [42 numeric loops](lanes/set/POOL.md) | measured: they don't pay as a general road |
| [foundations](foundations), [readings](readings) | The proofs behind the design: limits, engines, pauses, trees; and a limit inside a move | proved |
| [timing](timing/time.py) | How we time (see C12 and C13 for the quiet runs) | measured on the branches of their day |
| **[register](register)** | **Start here for what's open:** claims, findings, questions, decisions, differences from `main` | `bun register/check.ts` |

On other branches: `rfc02/meaning` (`verne FILE` is a look at one tree; it needs `main`'s next steps on crutcher/verne#2191), `rfc02/next` (the old base, with handlers for `try`: crutcher/verne#1637),
`rfc02/engine-contract` (what an engine owes the machine), `rfc02/engines` (a proved interpreter for the whole definition, slow, on an earlier version of it: C56).

**Open questions that others may want a say in:** two machines and the bridge between them (crutcher/verne#2239), whether a program may catch a limit (crutcher/verne#2240), whose lowered code proofs about
`Base` are about (crutcher/verne#2241).
