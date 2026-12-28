# What a call that returns normally can change for its caller

**The proofs here are about a small model of `try`, `catch` and `rethrow`, not about [our definition](../definition) and not about Julia.** It has one task, structured code, and numbers in place of values and backtraces. What ties it to Julia 1.14.0-rc1 is 32 runs of one family of programs, whose logs it predicts.

```julia
function change()
    try
        rethrow(2)
    catch inner
        return inner
    end
end
try
    try
        throw(1)
    catch original
        change()          # 2, a normal return
        original          # 1, still
        rethrow()
    end
catch last
    last                  # 2, not 1
end
```

Julia keeps the exceptions that are being handled on a stack. `rethrow(2)` replaces the one on top and keeps its backtrace. Leaving a `catch` cuts the stack back to its old height, and the replacement survives that.

**The call needs to show nothing of it.** In [silent.jl](silent.jl) two calls both return `nothing`. After one the outer handler gets 2, after the other 4.

## What is proved of the model

| | Says |
|---|---|
| `sufficient` in [Record.antt](src/Record.antt) | After a normal return the new stack is the old one with another value on top, if it wasn't empty. So whoever has the old stack needs only that value. |
| `insufficient` in [Boundary.antt](src/Boundary.antt) | The old state, the normal return and the log aren't enough to work out the new stack. |
| `necessary` in [Record.antt](src/Record.antt) | Take the calls that catch 1 being handled, replace it by `v` and return, one for each number `v`. If a message from the call lets the receiver work out the new stack, then the messages for two different `v` are different. |
| `simulate` in [Machine.antt](src/Machine.antt) | The recursive reading of a program ([Catch.antt](src/Catch.antt)) and a machine with explicit frames end in the same way. |

`necessary` is about this one family, from one starting state, and a receiver that doesn't know which call it was. It gives no size in bytes.

**Use:** a shortcut that replaces a call by its result has to hand on the exception on top as well.

## What was compared with Julia

[cases.jl](cases.jl) runs 32 programs: four ways to throw or rethrow, no or three calls in between, with or without a handler in the helper, and with or without an older exception below. Each writes down the caught value and the whole stack at every step. AnTT checks that both readings of the model give these logs. [witness.jl](witness.jl) is the example above. Two backtraces are only compared for being the same.

**What isn't covered:** several tasks, `finally`, jumps out of a `catch`, exceptions that are changed in place, and whether the definition gives the same logs.

## Run it

Set `RATTLE`, `ANTT` and `JULIA` as in [check-experiment.ts](../check-experiment.ts). It takes about ten seconds.

```sh
bun docs/frontier/rfc02/returning-call/check.ts
```

96 declarations are admitted, without holes, 32 of them the logs.
