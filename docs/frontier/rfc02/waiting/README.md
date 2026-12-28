# What a waiting task keeps

Julia prints a warning and then finishes the import. In [the definition](../definition) every byte that is printed goes out as a question to the host, and the task waits for the answer. **What has to stay in the state meanwhile, so that the task goes on where it was?**

**The rest of the operation, as plain data.** The state holds a `Pending` ([State.antt](../definition/src/State.antt)): the question, and what is left to do with the answer. For an import that warns this is the binding still to be made. For a `read` it's the place where the bytes go. The answer finishes the operation, and the frame goes on with its next statement.

Before, the state held only the question, and the answer started the statement again. Two things went wrong in an import that warns (crutcher/verne#3153):

* `using` and `import` of a name that doesn't exist yet became the same. Later, `late() = 42` has to be refused after the first and accepted after the second.
* Called through `invokelatest`, `invoke_in_world` or a splat, the import warned again after every answer, without end.

## What is proved

[Imports.antt](Imports.antt) starts from images that Julia makes of [import.jl](import.jl) and of [a prompt](../needs/programs/line.jl).

| Theorem | What it says |
|---|---|
| `four` | Each of the four ways to call the import writes one warning and returns 2, whatever the host answers |
| `flags` | With either flag the warning is the same. After any answer the import is there with its own flag, and only `import` lets the function be extended |
| `retained` | The two waiting states are different |
| `changed`, `no_edit` | If the definitions change while the warning waits, an import that still has a binding to make stops the run as unsupported. An import that is ignored goes on |
| `stream`, `read_line` | The prompt writes `ready>`, reads `abc` and a line feed a byte at a time, and returns 3 |

For a write in any state, with any other threads, see `write_once` in [Writes.antt](../definition/src/Writes.antt): after the answer that thread asks nothing, its stack is as deep as before, and unless the run ended its frame stands at the next statement.

## What is compared

[run.ts](run.ts) runs the same programs in Julia 1.14.0-rc1 and rc2, each in a fresh process: the four calls, both flags, the byte count of `write(io, 0x41)` and the prompt. Both print and return what the theorems say.

## What it doesn't say

* That the definition is Julia. The images come from a script that isn't proved, and only these programs were compared.
* What Julia does if another task defines something while an import's warning is printed. Julia holds its world lock over both steps. The definition has no such lock, so it stops there.
* When Julia reads the bytes of a write that another thread is changing. Here they are read when the write asks.

## Run it

On Linux x86-64, with Bun, a Rattle checkout and AnTT (`RATTLE`, `ANTT`), from the root of the repository:

```sh
EVAL_WORK=$(mktemp -d) JULIA=RC1 JULIA_RC2=RC2 bun docs/frontier/rfc02/waiting/run.ts
```

`RC1` and `RC2` are the two `julia` binaries. Without `JULIA_RC2` only rc1 is asked. It takes a minute, nearly all of it for Julia to start, and checks the 17 declarations of `Imports.antt` and the two images without the cache.
