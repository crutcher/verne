# Choosing a method, and when an old answer still holds

When a Julia program calls a function, the definition (`../definition/src/Choice.antt`) looks through every method there is and picks one. An engine wants to
remember the answer. This folder proves when that is safe, for the definition's own choice of methods, `Choice.ours`.

| | What it says |
|---|---|
| `Store.choose_key` | Two sets of definitions give the same choice for a call, if types have the same parents in both and the methods that *could* match are the same, in the same order. Everything else that a program adds, constants and other functions, changes nothing |
| `Store.reuse` | An answer from before still holds after new methods were defined, if none was removed and none of the new ones could match this call. Then only the new ones need a look |
| `Buckets.hit` | For an ordinary function the methods that could match are those whose signature names this function, plus the few that leave the function open |
| `Heads`, `Arity` | Which methods can be skipped without reading their whole signature: another function's, or a wrong number of arguments (with an example where the number alone isn't enough) |
| `Cases` | Examples: a method removed and added again is refused; a parent declared later changes an old answer |

Run here. On a fresh checkout set `EVAL_WORK` to an existing scratch directory.

```sh
./antt.sh check --no-cache src     # 146 declarations, 4 s
nice -n 19 bun bench.ts            # a model of the table, unproved: 27 to 50 ns for an answer found again, its key included
```

`counts.tsv` has, for the 35 questions that `gcd(12, 18)` asks in Julia 1.14.0-rc1, how many of the 3,696 methods with an open function are left after each test: none in the end.

**What isn't here:** a program that keeps such a table. With 27,500 functions in the table a hit took 76 to 460 ns, by the state of the machine's caches. The first search for a new
question wasn't timed. That the signatures of rc1 are carried over rightly into the definition's form isn't proved.
