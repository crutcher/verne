# RFC 02: what a running program is

The research of RFC 02 (crutcher/verne#921), with RFC 01 and 12. This branch, `rfc02/trunk`, is today's `main` plus the folders below and the crate `crates/verne/kernel`. It changes no file of
`main`, so `main` is merged into it as it moves. Finished pieces go up as pull requests of their own, in Float.

| Folder | What it is | How sure |
|---|---|---|
| [definition](definition/ARCHITECTURE.md) | Julia without `Base`: a state of plain data, one move for one statement, and a table of primitives | checks from nothing in 8 s; its programs agree with 1.14.0-rc1 as its `LOG.md` counts |
| [evaluator](evaluator) | Runs that definition as data, outside the proof checker, and says in six minutes what a change breaks or repairs (`count.ts`). Turns a program into a checked theorem about its run (`prove.ts`) | agrees with the checker on all 1,163 programs that have an answer; **nothing proved** |
| [unknown-inputs](unknown-inputs) | Theorems about Julia functions for all inputs, straight from Julia's lowered code, and a script that writes the mechanical part | proved, for 26 functions by one command, also with new objects, arrays and throws, and for `gcd`, `lcm`, `reverse!`, `push!`, `filter` and `_fill!` of `Base`; and for 20 of 21 more functions of `Base` that a lot chose. [What the next function costs](unknown-inputs/next-method): of 20 new ones by lot, 1 got a theorem with no line by hand |
| [julia-tests](julia-tests) | 400 of Julia's own tests, drawn by lot, on the definition: which are right, and what stops the others | ran: 224 right (one of them, J0262, by a look by hand), 58 stop and say why, 3 run out of moves, 114 have no whole image, one differs on purpose |
| [stackless](stackless) | An interpreter in Rattle with every call as data, under one contract that stays as it learns more | proved; covers very little so far |
| [extract](extract) | A script that writes the interpreter's primitives and their proofs from the definition | proved code for 125 of 321, for selected arguments; the first 121 leave the heap as it is |
| [jump](jump) | The stackless interpreter goes into compiled loops and comes back with whole frames, under the same contract | proved, for two loops by hand; the rule for all others is ten lines |
| [same-state](same-state) | A program never misses an object that nothing leads to: one proof for the whole definition, written by a script | proved; an object whose address was asked for as digits is kept for good |
| [numbers](numbers) | When an object gets its number (`objectid`) and its address: only when a program asks, and what a program may count on then | proved: asked twice, the same answer, whatever any task does in between. That one allocation left out changes no answer is proved for one task's sequences of actions |
| [emit](emit) | A script that writes compiled code for a Julia function, with the proof that the interpreter may jump into it | proved for seven functions; two of them without a line by hand. And for four methods of `Base` as whole calls on their own, not yet installed in the interpreter |
| [from-text](from-text) | A theorem about what a Julia program prints, from the bytes of its file, through Verne's own parser and lowerer | proved for 26 of 450 programs tried; the translation between the lowerer and the definition is trusted |
| [reopen](reopen) | Open the failure of a Julia program on another machine, and walk back to the write that caused it | works on small programs; the states are the definition's, the debugger isn't proved |
| [needs](needs) | The seven things that RFC 02 wants from frames as data, each with a program, beside `main` and Julia; and five new uses tried small | runs with one command; several are theorems |
| [base-compiled](base-compiled) | 15 methods of `Base` on `Int64`, compiled, each with a theorem for all inputs | proved; about half of the hand-written lines are shared |
| [plain-rattle](plain-rattle) | Four Julia loops and two small functions as compiled Rattle functions that return exactly what the definition's run returns; a script wrote them | proved; faster than `julia -O1` on these four |
| [plain-gpu](plain-gpu) | Three of these functions as a map over an array on a graphics card, compared with Julia on 100 million inputs; what a proof for the card must assume | the map is proved from stated assumptions; the card itself is tested, not proved |
| [fast-paths](fast-paths) | `main`'s hand-written operations on `Int64` against Julia's own code, for all inputs | proved, 13 functions |
| [choosing](choosing) | When the choice of a method may be remembered | proved for the definition's own choice |
| [index](index) | Names, types and methods found in an index instead of a walk through the definition's lists, and the last choice of a method remembered | proved equal to the definition's own answers; no engine uses it yet |
| [tasks](tasks) | Julia's tasks, threads and waiting: what to settle before proving an engine, and what may follow a pause | an exact replay and the facts about switching are proved, and two mistakes found here are repaired in the definition; the recommendations are not |
| [own-lowering](own-lowering) | `Base`'s methods as Verne's own parser and lowerer make them, run in place of Julia's | counted: 47.6% of the statements taken; 1,877 of 1,897 methods that ran agree |
| [from-source](from-source) | Which functions of `Base` run on `main` today from Julia's own source, and what stops the others | ran at 814fab0cf: 42 of 243 agree with Julia, 201 are refused |
| [boot-load](boot-load) | Julia's own `boot.jl` and `essentials.jl`, loaded by the definition from an empty world, and compared with Julia | ran and replayed as a theorem; what needs our own prelude doesn't work in that world yet |
| [walls](walls) | What gets slow in Verne's `main` as the library grows, measured with one command | ran, on made-up definitions |
| [floor](floor) | What runs while the first 29 files of Julia's `Base` load, name by name, with Julia's answers | measured on 1.14.0-rc1; not proved to be the smallest set |
| [transcribe](transcribe) | Rattle code whose contracts are about the definition's own functions | proved, 38 functions; a trial |
| [kernel](kernel) | Julia's own `Base` on a kernel in Rattle | runs all 204 test programs; **nothing proved** |
| [front-end](front-end) | Verne's own parser and lowerer before Julia's `Base`, on that kernel | measured: 541 of 1,008 examples refused, 380 agree; **nothing proved** |
| [prove-base](prove-base) | 22 functions of `Base`, proved from the code that Julia lowers | proved, over a small machine of its own |
| [walk](walk) | `verne walk`: backwards through a run, to the line that changed a value | tested; its crate stays on `rfc02/walk` until `main` has handlers |
| [lanes](lanes) | Blocks on loops that we didn't write | measured: they don't pay as a general road |
| [foundations](foundations), [readings](readings) | The proofs behind the design: limits, engines, pauses, trees; and a limit inside a move | proved |
| [timing](timing) | How we time, and the quiet runs | measured on the branches of their day |
| **[register](register)** | **Start here for what's open:** claims, findings, questions, decisions, differences from `main` | `bun register/check.ts` |

On other branches: `rfc02/meaning` (`verne FILE` is a look at one tree; it needs `main`'s next steps on crutcher/verne#2191), `rfc02/next` (the old base, with handlers for `try`: crutcher/verne#1637),
`rfc02/engine-contract` (what an engine owes the machine).

**Open questions that others may want a say in:** two machines and the bridge between them (crutcher/verne#2239), whether a program may catch a limit (crutcher/verne#2240), whose lowered code proofs about
`Base` are about (crutcher/verne#2241).
