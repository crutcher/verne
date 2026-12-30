# Exceptions: `try`, `catch`, `else` and `finally`

What lowering (#2091) and evaluation (#1637) of `try` have to do, as Julia 1.14.0-rc1 does it
(M10, #29; Verne refuses every `try` today). A name in parentheses is a program
`tests/conformance/unsupported/try_NAME.jl`. Lines are of rc1's source; `linear_ir.jl` and
`desugaring.jl` are JuliaLowering's.

## The statements

Julia keeps, per task, a stack of **handlers** and a stack of **exceptions being handled**, newest on
top. A handler holds the scope and the world age of its `enter` (`src/rtutils.c:264`).

| Statement | What it does | Where |
|---|---|---|
| `%i = enter #L` (an `EnterNode`, perhaps with a scope) | pushes a handler whose catch block is at `L`; `%i` is the exception stack's **depth** now; a scope operand is evaluated before the handler is in force, then installed | `src/interpreter.c:660` |
| `leave %i, …` | normal exit: removes those handlers, innermost first, and restores the scope; world age and exception stack stay | `src/interpreter.c:757`, `src/rtutils.c:337` |
| `%j = the_exception` | the newest exception being handled, or `nothing`; it takes nothing off, and works in a callee too | `src/interpreter.c:370`, `src/jlapi.c:199` |
| `pop_exception %i` | cuts the exception stack back to depth `%i`; entries below keep whatever they hold by then | `src/interpreter.c:786`, `src/rtutils.c:372` |

`Base.rethrow` is an ordinary call. It raises the newest exception again, adding nothing
(`rethrow_callee`). `rethrow(x)` first overwrites the newest one with `x`, where `throw(x)` adds `x`
above it (`rethrow_replace`). With an empty stack both raise `ErrorException` (`rethrow_empty`;
`src/task.c:828`).

## A throw

`throw(x)` takes any value (`any_value`). An error that Julia itself raises, such as a
`BoundsError`, goes the same way (`runtime_errors`). It pushes `x` on the exception stack and jumps
to the newest handler of the task, however many calls up it is (`across_calls`;
`src/task.c:783`). That handler is removed, its scope and world age come back, and execution goes on
at its catch block. So:

- The calls in between are dropped.
- The assignment that was running does not happen: the statement is abandoned (`slots`).
- A callee's value is stored in the caller's step. A store that fails is the caller's throw, and the
  caller's handlers see it (`failed_store`).
- With no handler the task fails. At top level the program ends, and Julia prints the exception
  stack newest first, joined by `caused by:` (`base/errorshow.jl:1439`).

| On a catch | What |
|---|---|
| Restored | scope; world age |
| Not restored | the exception stack (the throw added to it); local and global variables; mutated objects; printed output; definitions, constants and new globals, which exist but may be too new to see |

The world age is that of the `enter`, so the catch block, a `finally` run by a throw, and the rest
of the statement see constants and methods as before the `try`, until `latestworld` or the next
top-level statement (`world_catch`). A normal `leave` keeps the newer world (`world_leave`). Which
bindings have a world range is in [world-age.md](world-age.md).

Verne restores the world on a catch, so methods agree. Its globals have one binding per name, the newest,
not one per world, so until #3140 a catch that could see an older binding is refused (R1565, `stale` in
`EvalIr.antt`): when the statements the `try` covers may rebind a name (a constant, type, struct or typed
global), or the current module gained a binding since the `enter`.

## Lowering the arms

`catch` and `finally` together are a `try`/`catch`/`else` inside a `try`/`finally`
(`desugaring.jl:2222`). Each arm is its own scope (`arm_scopes`, `fresh_local`). A named `catch e`
starts with `e = the_exception`, an ordinary assignment, so it writes an enclosing local `e` if
there is one. The value of the whole is the value of the arm that ran (`forms`, `value`).

`try`/`catch`/`else`, as a value that is used and not returned (`linear_ir.jl:571`):

```
    %t = enter #C
    body                  its value is the result only if there is no else
    leave %t
    else                  outside the handler: what it throws goes further out (else_arm)
    goto E
C:  e = the_exception     the handler is gone already
    catch body
    pop_exception %t
E:
```

A throw from the catch block leaves the `try` with the earlier exception still under the new one,
until an enclosing `catch` pops both (`from_catch`).

`try`/`finally` has **two copies** of the `finally` block, so that the exception stack's depth is
known at every statement:

```
    %u = enter #X
    tag = -1              set again each time round a loop
    body
    leave %u
    goto N
X:  finally block         the exception is still being handled (finally_throw)
    Base.rethrow()        resolved in Base, whatever the program calls Base
N:  finally block         normal end, and every return, break and continue
    go on with the exit that tag names
```

## Exits

At each statement, lowering knows the handlers entered and the catch blocks in progress.

- **`break`, `continue`, `@goto`:** `pop_exception` to the mark of the outermost catch block left,
  then one `leave` of the handlers left, innermost first, then `goto` (`break_inner`,
  `leave_catches`; `linear_ir.jl:192`). A jump into a `try` or a `catch` block is a
  lowering error, and so is `@goto` out of a `try`, `catch` or `else` that has a `finally`
  (`desugaring.jl:2210`).
- **`return`:** the value is computed where it stands, then every handler is left, then the declared
  return type converts it, then the exceptions are popped (`linear_ir.jl:248`). So a failed
  conversion of a `return` in the body escapes this `try`'s `catch`; from a `catch` block it is
  thrown while the first exception is still on the stack (`return_convert`).
- **Across a `finally`:** a `return`, `break` or `continue` saves its value, sets `tag`, pops and
  leaves handlers up to and including that `finally`'s own, and goes to `N`; after the block the tag says where
  to go, perhaps through the next `finally` out (`finally_return`, `finally_loop_exits`,
  `finally_catch_exits`; `linear_ir.jl:235`).
- **An exit or throw from `finally`** replaces what was pending: a value, a jump or an exception
  (`finally_override`, `finally_second`).

In Verne's IR the catch block becomes a successor of `enter`, which `spread`, `follows`
(`crates/verne/ir/specs/Lib.antt`) and `crates/verne/ir/specs/Blocks.antt` have to know.

## What must never be caught

`exception_kind` decides what may be caught, not a list of exceptions. No handler, and no `finally`
block, runs for:

- **A refusal:** an exception of kind `Unsupported` (`unsupported`, `refused n`, `foreign_unbound`
  in `crates/verne/base/specs/Lib.antt`). Verne doesn't know what Julia would do, so the run ends
  there.
- **Running out of fuel.** At the root it is `out_of_fuel`, not an exception. Inside a call the
  recursion carries it as `thrown exhausted` (kind `Exhausted`) until the root
  (`out_of_calls`). A lookup for a handler must pass it on.

These are Verne's own stops, so no Julia program shows them. Test them beside the evaluators.

**Open (#2240): the depth limit.** Julia raises `StackOverflowError`, which a program may catch.
Verne raises `stack_overflow` at `Limits.call_depth`, the same in both evaluators. Once there are
handlers, either it stays catchable, and a finished program's answer can depend on the limit, or it
stops the run like fuel, and the evaluator has to tell it from a `StackOverflowError()` that the
program throws itself. No program here depends on the answer.

## The two evaluators

Both run a statement with one step, `s_step` (`crates/verne/eval/specs/EvalIr.antt`;
[machine.md](machine.md)); the recursion's `step_with` is `s_step`, then `run_control`. Today a
`stop` ends the run. With handlers:

- The **exception stack** belongs to the task, so it goes where callees and callers both see it. The
  **handlers** belong to an activation: each holds its `enter`, catch address, scope and world.
- **The recursion** (`run_from_with`): an activation that gets a `stop` looks at its own handlers.
  With one, it goes on at the catch block; with none, it returns the throw to its caller, whose call
  step gets it and looks in the same way. The effects of the callee on the process stay.
- **The machine** (`move`, `returned_to`): `Suspended` has to save a caller's handlers. A `stop`
  looks at the running activation's, then pops `callers` from its end until one has a handler, and
  resumes it with that caller's frame, fuel and world, and the current process. The search must
  lower the measure that `s_run` ends by.
- **Throws from outside `s_step`:** a callee's value that can't be delivered, the call-depth limit
  and the answer to a foreign request. One function decides whether an activation catches, for these
  too. In the recursion they are `step_with`'s `stop`; in the machine they come from `returned_to`
  (the search starts at that caller), `moved` and `serve` (at the running activation).
- Either way the catching activation keeps its own fuel, as after a return, and the two must still
  agree (`crates/verne/eval/lemmas/Agree.antt`).

## Not covered

No program yet for: tasks (a child starts with its parent's scope and world age and an empty
exception stack, `src/task.c:1105`), `@with` scopes, stack traces, interrupts, `GC.@preserve`, and
programs that end in an uncaught error (`tests/conformance/reports/`, once `try` runs).
