# In rc2, asking whether a name exists can change what an older world sees

**Two modules import the same two others. One has asked `isdefined` before, the other hasn't. Now they see different things in the past.** This was run on Julia 1.14.0-rc2 only; nothing here is about [our definition](../definition), and nothing is proved.

Modules `A` and `B` both export `x`, and only `B` has given it a value, 2. `Left` and `Right` are the same: `using ..A, ..B`. Remember the world. Then `A` defines its `x`, too. From now on `x` is ambiguous in both, as it should be. In the remembered world it should still be 2:

| Who asked `isdefined` before | `Left` sees | `Right` sees |
|---|---|---|
| nobody | nothing | nothing |
| `Left` | 2 | nothing |
| `Right` | nothing | 2 |

With one or two modules between `A` and the two, both see 2 in all three cases ([paths.jl](paths.jl)). So a program that replays an older world can't rely on Julia for this.

**How often:** [graphs.jl](graphs.jl) makes 150 random graphs of modules and compares them with six rules that one might expect.

| Rule | Broken |
|---|---|
| giving a value to a name that is already exported leaves older worlds alone | in 53 of 300 reads. In all 53 the module imports it directly and hadn't asked before |
| a cycle of imports has a value exactly if a way leads out of it, or the module has edition 1.13 | in 40 of 150 graphs |
| if a module of the cycle then also uses one more module with that name, there's a value exactly if no way led out before | in 40 of 150 |
| a name that was deleted and declared again has no value | in all 150 |
| after that, a write in an older world is seen there, and only there | in all 150 |
| declaring another type for a name that has one is an error of a known text | in 75 of 150 |

The rules are ours, and Julia's documentation doesn't promise them. Which of these are bugs isn't decided here.

## Smaller cases

[cases.jl](cases.jl), each with an assertion:

- **An import is of the name, not of the value.** If `x` is exported by two modules that have it from the same one, there's no conflict, and a new value is seen through both.
- **`local y::T` looks `T` up at each write.** If `T` was `Int` and is now `Bool`, the next write to `y` makes a `Bool`. A method's signature keeps the type that it had.
- **After `delete_binding` and `global x::String`** the declared type is `String`, and the old value 1 is still there.
- **In a `catch` at top level** a method that was added in the `try` can be out of sight again: `f(1)` was 2 in the `try` and is 1 in the `catch`, and `invokelatest` gives 3.
- **Making a function to read the world counter** moves the counter. Calling it doesn't.
- **A macro that changes a constant** is seen by the next macro in the same `:toplevel` expression, and not by one in the same block.

## Run it

Set `JULIA_RC2` (1.14.0-rc2). It takes about a quarter of a minute.

```sh
bun docs/frontier/rfc02/binding-time/check.ts
```
