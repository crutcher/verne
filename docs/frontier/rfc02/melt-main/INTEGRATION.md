# Where a compiled method could run

The hook belongs at the top of the positive-budget loop in
`crates/verne/eval/src/eval_ir.rt`, in `s_listen_with`, before decrementing
`left`. Keep its two postconditions, including the state of the foreign
binding. A proposal takes only the machine state, with the same stack
limit, outer code and body table as this listener.

1. If a request is pending, leave it to `turn_one`. Otherwise try a
   checked row for the active body and pc. On a miss, spend one turn in
   the usual way. This keeps exception, output and foreign service in
   one place. Service costs a turn and consumes no activation fuel.
2. A hit supplies a positive count and a complete successor. Accept it
   only if the count fits `left`. Subtract that count, install the
   successor and continue. An overrun is a miss, even if the eventual
   result is known. Never truncate the count while keeping the state.
3. Require evidence of `Budget.Sound` for the actual row. Every skipped
   move must continue, have no request on either side and end with an
   empty trace. This permits the host to pause after any number of
   turns. It assumes no interruption inside a hit. No call to the
   foreign binding is allowed in a hit.

## Which row

Use the identity of an immutable program snapshot and a body index.
Code zero denotes the outer thunk. Code k greater than zero selects
body k minus one. A name or a source position cannot identify that
body. For a persistent key, compare the actual CodeInfo including
operands, slot names, argument count, varargs and site, and each body
it refers to. A hash can narrow a search. Check equality before reuse.

Key the certificate to the evaluator and representation versions too.
Keep a separate guard for every fact folded away. Examples include the
frame world, visible methods and signatures, declarations, static
parameters, global bindings and heap facts. Redefinition, a world
change, another prelude, a replacement store or an aliasing write
can invalidate such facts. A conservative first implementation can
discard dependent entries on each change. Retain an old-world entry
only with evidence for that world. Recheck the pc, operand tags, slot
layout, caller room and fuel assumptions on every use.

## What the experiment checks

The five whole-move graphs specialise an exact quiet value, a complete
starting tree and a fixed layout of registers. The generated `Graph*`
modules prove the representation at block zero for every choice of
those registers. A lookup in an actual listener would still have to
match the current state and build the registers. `WholeHit.Entry` states
its obligations. A match must select a block in this program, satisfy
its facts and build a representation of the full current state.
`WholeHit.listener` proves the result for every such lookup, including
one which misses. A live end with at least one move gives a hit. Stops,
requests and buffered events make the graph decline. A caller can cap
the proposed length before a return to keep the preceding moves.

The compact increment row needs less at entry. `Prelude.offer` uses
a static proof that `code_at` chooses the increment body. It checks
the active code, pc 1, a self named `f`, an integer argument, four
undefined results, empty statics, no pending request, no events and
no override of `Main.+`. This last guard implies a lookup of function
45. Integer addition takes the builtin path without a world-sensitive
method probe. The graph leaves the caller, process and world alone
and stops before the return. `PreludeRun` instantiates this row at code
24, after the prelude. The proof starts after dispatch. The count and
worlds in this trace are examples. The body lookup and guards are what
the row needs.

## What needs checking at the boundary

Import the real generated declarations and budget theorem in the build.
Tie the checker inputs to the program and entry proof used by the
runtime. In particular, the file reader here has no such theorem.
Prove the Rattle matcher, register operations, materialisation and count
conversion against the row. Then the generator and cache search may
propose candidates without deciding correctness. No installed evaluator
changes in this experiment.
