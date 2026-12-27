# When a Julia object gets its number and its address

Every Julia object has a number (`objectid(x)`) and an address (`pointer(a)`, then `UInt(p)`). An engine that gives each new object both at its birth can never leave an
object out: the next object would get other numbers, and a program could print the difference. So [the definition](../definition/ARCHITECTURE.md) gives them out late. A new
object has only a private name. **The first `objectid` gives it the next number, and the first need for the digits of its address gives it the next free range.** Casting a pointer
to an integer, adding to it, and subtracting two addresses of one object need no digits. This folder proves what a program may count on.

| | What it says |
|---|---|
| `Stable.twice`, `variable_twice` | Ask for the number of an object, or of a free type variable, twice, with any actions and any moves of any tasks in between: the answer is the same, and the second question changes nothing. A string's number comes from its bytes |
| `Addresses.address_twice` | The same for an address, if the object has already been made and the first question got an answer. (With no addresses left, a question for new digits stops the run) |
| `Relative` | A new object takes no number and no address (`at_birth`). Comparisons and sums with one pointer work with no addresses left at all (`heap_trip` and its neighbours) |
| `Shift.skip` | Leave one allocation out: a task that goes on making objects, writing cells and asking for numbers and addresses gets the same answers, though all its later names have moved by one |

Run here. On a fresh checkout set `EVAL_WORK` to an existing scratch directory.

```sh
./antt.sh check --no-cache -j 2 --process-memory 4GiB src     # 77 declarations, 6 s
```

The programs that compare this with Julia 1.14.0-rc1 are [`many_numbers.jl`](../definition/tools/programs/many_numbers.jl) and
[`many_dimensions.jl`](../definition/tools/programs/many_dimensions.jl); run them with [`compare.py`](../definition/tools/compare.py). They compare how numbers relate, since rc1
itself gives others in each run. That a whole Julia program never misses an object that nothing leads to is proved in [same-state](../same-state/README.md).

**What isn't here.** `Shift.skip` is about sequences of actions by one task, not about Julia's own code, which could choose a method by a name. Two tasks that ask about two
objects in the other order get other numbers, and an engine has to keep that order. An object keeps its number and its address for good, so a program that hashes every pointer
keeps every object.
