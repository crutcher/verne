# Compiled code when a method is added later

Compiled code for `f` that calls `g` rests on a choice: which method of `g` runs. In Julia a definition can change that at any time. **The question: when may compiled code stay after a new definition, and how does it notice when it may not?**

**The answer, proved for one call, `g(::Int64)` inside `f`, and any history of method definitions:** the choice stays if the new method belongs to another function in a narrow sense (next section). After any other
change the method is looked up again, and the compiled code runs only if the answer is the one that it was made for. A caller that began before the change keeps the old method, as in Julia.

[program.jl](program.jl) shows all of it. `g(x)` doubles at first; a running function then replaces it by one that multiplies by 20, and calls `f` in both ways:

| Call of `f(11)` | World | Method of `g`, by event | Answer | Compiled code |
|---|--:|--:|--:|---|
| at the start | 3 | 1 | 22 | runs, ×2 |
| after `g(x)` is replaced, by `invokelatest` | 5 | 4 | 220 | none fits yet; the one for ×20 is switched on |
| the same running function, plain call | 3 | 1 | 22 | runs, ×2 |
| after a method is added to `h` | 6 | 4 | 220 | runs, ×20, its choice copied and not looked up |
| after `g(::Int64)` is added | 7 | 6 | 330 | none fits |

Julia 1.14.0-rc1 gives the same five answers. A *world* is the number of definitions that a caller sees; an *event* is one definition or removal, and its number is never used again.

## What counts as unrelated

The new method's function must have a type of its own, not abstract and without parameters, other than that of `g`. An ordinary `h(…)` qualifies with any arguments and any body. So these don't, and lead to a new lookup:

| New definition | Does Julia 1.14.0-rc1 change its answer? | Here |
|---|---|---|
| another method of `g`, also for other arguments, as `g(::String)` | only if it fits the call better | looked up again; for `g(::String)` the choice is the same |
| for an abstract type of functions, `(a::A)(x::Int64)` with `typeof(g) <: A` | yes, the call became ambiguous | looked up again |
| for a type with parameters, `(::P{Int})(x)`, or a `Union` | yes, if `g` is one of them | looked up again, by the rule's text; we tried none |
| a method that is removed or replaced | yes, if it was the one | looked up again |

**New types aren't covered at all:** the list of types is fixed throughout, and so is every type's parent. Whether `f` itself is still the method to call isn't either: the theorem begins when `f` has been entered.

## What's proved

[Statement.antt](src/Statement.antt) has the two claims, [Proof.antt](src/Proof.antt) the proofs, against [the definition](../definition):

* `Sound`: if the choice recorded for the caller's world is the compiled code's own method and five moves are left, one jump gives the state that five moves of the definition give. The whole state, with the caller waiting.
* `Stable`: an unrelated method leaves that choice as it was, and the code stays valid.
* `remember`: a choice recorded for an old world stays right whatever methods are added or removed later.
* [Cache.antt](src/Cache.antt): after any other changes a new lookup is enough. [Sweep.antt](src/Sweep.antt): the whole program above, stopped after each number of moves from 0 to 40, for every input word.

## What it costs, and what that leaves out

The check in compiled Rattle takes a median of 4.10 ns, of which the empty measuring loop is 2.20 (41 trials of a million checks on a busy machine; quartiles 3.74 and 4.58). It reads one entry of an array by the world's number and compares.
A miss takes as long. That is the best case: always the same world, and a table of eight entries.

* **Nothing fills that table while a program runs.** It is a constant in the compiled program, and AnTT checks its five entries. The choice is copied in AnTT, not in machine code, and has no measured time.
* **Each definition makes a new world, and each recorded call needs an entry for it,** also after an unrelated method. What that costs with thousands of calls is open; ranges of worlds, as Julia has them, would avoid it.
* Julia has no check at all here: it compiles `f` to one shift and throws that code away when a definition makes it wrong.
* The program was translated by hand and flattened ([Program.antt](src/Program.antt)); only its run is proved. The part that recognises a caller of `f` knows this program.

## Repeat it

`RATTLE` is a checkout of Rattle, `ANTT` its proof checker, `JULIA` Julia 1.14.0-rc1, `EVAL_WORK` an existing folder for scratch files.

```sh
nice -n 19 ./check.sh --no-cache src     # the proofs, some ten seconds
nice -n 19 ./run.sh                      # those, the answers against Julia, and the timing; builds with Bazel
```
