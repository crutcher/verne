# The gate, beside Verne

[The binary](src/main.rt) loads each definition with Verne, makes the slot, and compares the guarded
call with Verne's listener on a fresh copy of the same state, and both with a literal answer. It
exits with 0 if all is well. [The folder above](../README.md) says what is proved, and has the
command.

| Program | Age of the caller | Runs | f(14) | f(21) |
|---|---|---|---|---|
| gcd | new | compiled | 7 | 21 |
| add `g` | new | compiled | 7 | 21 |
| add `g` twice, not in the table | new | Verne | 7 | |
| add `g`, `Main.rem` and `f(n) = 99` | new | Verne | 99 | 99 |
| the same | old | compiled | 7 | 21 |
| the same, with the slot for the old age | new | Verne | 99 | |
| add `Main.rem` alone | new | compiled | 7 | 21 |
| then replace `<` | new | Verne | refused (R1584) | |
| `f(n) = 99` alone, with the same method number and age as gcd | new | Verne | 99 | |
| then gcd again, under another number | new | compiled | 7 | 21 |

R1584 is Verne's own refusal of a replaced `<`. In Julia the answer is 21
([reuse.jl](../program/reuse.jl)).

Two more runs are of `g(21)`: straight through, and with a pause in which `Main.rem` and
`f(n) = 99` are installed. Both give 0.
