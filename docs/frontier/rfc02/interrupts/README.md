# The state at the end doesn't tell when an interrupt came

**This is proved of [our definition](../definition), for one small program, and Julia wasn't run.** In the definition a run follows a log with one input for each move, and an interrupt is such an input. Can the log be left out of a recording, and found again from how the run ended?

```julia
function rescue(price, fallback)
    try
        while true end
    catch
        price = fallback
    end
    price
end
```

**No.** Let one interrupt come after any number of turns, and another one turn later. Give the first run one more quiet input after it has returned. Then both logs have the same length, both runs ask nothing of the outside, and they end in exactly the same state. `impossible` in [Recover.antt](src/Recover.antt): no function of these three, not even one that is made for this program, gives back both logs.

**This rests on the input after the return.** In the definition, a machine that has finished ignores further input. Who writes down when the run first returned can tell the two apart.

## What to record

- **When it came is enough, here:** a number of quiet moves, the interrupt, and a number again (`compact` in [Capture.antt](src/Capture.antt)). That's for this log. For another engine, `Captured` says what has to be shown: that the record expands to the inputs that were used, and that the engine follows them.
- **Who wrote the 7?** After the interrupt one move writes `fallback` over `price`. If the old value is put back just after it, the run ends with 42 ([Replay.antt](src/Replay.antt), for every number of turns, a billion moves among them).

## An optimizer moves the interrupt

[Equivalent.antt](src/Equivalent.antt): `x*x + x*x` gives the same bits if the square is computed once, for every `Float64`, and takes 3 moves in place of 4. After three moves the short one has returned, and the long one hasn't. An interrupt there ends the long one with an exception. So two programs with the same answer aren't the same move for move. More inputs afterwards don't make up for it ([observable-exits](../observable-exits), C102).

**What isn't covered:** at which points Julia lets an interrupt in, and signals of the operating system. [tasks](../tasks) has more about that. The statements of the programs are written by hand in [Entry.antt](src/Entry.antt), and start behind the parser and the call.

## Run it

Set `RATTLE` and `ANTT` as in [check-experiment.ts](../check-experiment.ts). It takes about 15 seconds.

```sh
bun docs/frontier/rfc02/interrupts/check.ts
```

56 declarations are admitted, without holes.
