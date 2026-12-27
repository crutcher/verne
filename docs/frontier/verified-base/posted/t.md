**Which gap keeps most functions from running on Base's source? Our measurements, to help order the work.**

We took 116 functions of Base; 100 of them are answered by stand-ins today. For each we switched its row off, loaded rc1's own text for the methods that the calls need, and made one ordinary and one edge call. **"Right" means that both calls print what rc1 prints, on both evaluators.** It says nothing about a function's other methods.

| Gap closed | Functions right from source |
|---|--:|
| none (`main` at 1895b4183) | 21 |
| only `throw` as a primitive (#2824 and #2838, on `main` since) | 21 |
| only `Union{X...}` (#2787) | 21 |
| only constructors of builtin types, `Int8(x) = …` (#2910) | 21 |
| only `where` in the prelude (#1236) | 22 |
| only the integer intrinsics (#2807 and the layers below it), also by their bare names | 24 |
| integer intrinsics, `where` and `Union{X...}` together | **35** |
| all of them | 36 |

- **18 are right now and still answered by a stand-in:** `!=`, `>`, `>=`, `indexed_iterate`, `isxdigit`, `isdigit`, `iscntrl`, `iterate`, `typemax`, `typemin`, `prevind`, `isless`, `isequal`, `last`, `firstindex`, `isvalid`, `strip`, `fullname`. The three operators also need R1510 lifted for names that Base exports. Before a row goes, the function's other methods must load or go on refusing; `>(2)` in #2730 shows why.
- **`throw` alone frees none** of them for these calls. It matters for the error paths.
- **The integer intrinsics, `where` and `Union{X...}` belong together.** Together they free 14 more: `~`, `!`, `+`, `-`, `*`, `<`, `<=`, `==`, `div`, `rem`, `&`, `|`, `xor`, `/`. Most integer methods need all three.
- **What stops the other 80 next:** a type that the prelude lacks (`Ptr`, `Expr`, `DenseVector` and others) 23, a C call or `@eval` 11, dispatch gives up 9, other reasons 37.

**One price.** With the row for `isdigit` deleted, a call took 5.2 to 5.7 µs, before 1.3 to 1.4 µs (a loop of calls, best of 5, on a busy machine).
