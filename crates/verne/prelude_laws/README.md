# prelude_laws: laws about Base's methods, in the process every program starts from

Every run of a program starts from `BaseSource.base_process`, what Base's own source leaves
([`lower/prelude`](../lower/prelude/README.md), #2748). This crate has that process as a value, `P`, with the proof that it
is `base_process`, and laws about Base's methods that compute from it. So a law runs its own call and none of Base's
source, and costs what its method costs, however many files Base gets (#4420). The crate has no code: its lemmas are served
as `Rattle.prelude_laws.specs.Lemmas.*`.

**Use it when** a law speaks of a method that the prelude has, or of the process that programs start from.

**Not for** a method that the prelude doesn't have yet: `lower`'s `FromSource.of_text` takes its text alone, as `HashSource` does.
To have such a text run after the prelude's, among all its methods, use `with_text` below.

## Stating a law

```antt
from Rattle.lower.specs.Lemmas.Opened use running
use Rattle.lower.specs.Lemmas.FromSource as fs
use Rattle.prelude_laws.specs.Lemmas.ParsedPrelude as pp

isnothing-exact : (x : ℕ) → fs.Exact pp.P (bytes "isnothing") 6 30 (int x ∷ []) (bool false)
unfolding running
isnothing-exact x S fa σ hp = (refl, refl, refl, refl, refl, refl)

pub isnothing-base : (x : ℕ) → fs.Returns base_process (bytes "isnothing") 6 30 (int x ∷ []) (bool false)
isnothing-base x = rw pp.base-is (fs.returns pp.P (bytes "isnothing") 6 30 (int x ∷ []) (bool false) (isnothing-exact x))
```

`Exact` is one run with the arguments as variables, which the checker computes; `returns` gives every larger depth and fuel,
any binding, trace and heap; `base-is` brings the law from `P` to `base_process`. A method that branches on its arguments
needs a step for each branch: `CheckedAddBase`.

## Modules

| Module | What it holds |
|---|---|
| `ParsedPrelude`, written by the build | `P`, the process every program starts from, and `base-is : base_process ≡ P`; `tree`, what Base's files parse to together, and `parsed`, that they do; `with_text-is`, for one more text. |
| `ParsedFiles`, written by the build | `fileI` and `parsesI`: what each file parses to, and that it does. |
| `PreludeRuns`, written by the build | `processJ`, the process after each group of files, and `runsJ`, that the group's statements run to it from the one before. Each file is a group; one without a statement is in the group of the next (#4608). |
| [`Start`](lemmas/Start.antt) | The same facts, stated in a checked-in file: `tree-is`, `tree` is what Base's files parse to; `base-ran`, their run comes to its end, so `P` isn't the empty process that `base_process` falls back to; `base-is`. |
| [`Joined`](lemmas/Joined.antt) | The steps that join those proofs, for any files and any statements; `with_text tree s`, how Base's source ends with the text `s` as one more file. |
| [`BaseMethods`](lemmas/BaseMethods.antt) | `isnothing-base`, `greater-base`: `isnothing` and `>` for all `Int64`s. `base-names-no-main`: no body of Base's names a global of Main's. |
| [`CheckedAddBase`](lemmas/CheckedAddBase.antt) | `checked_add-base`: `checked_add` of two `Int64`s whose sum fits. |
| [`HashPrelude`](lemmas/HashPrelude.antt), [`GcdPrelude`](lemmas/GcdPrelude.antt) | `hash-after-prelude` and `gcd-after-prelude`: the prelude's `hash` of two words, with one line of text for `*%` of an `Int64` and a `UInt64`, and the generic `gcd` of two `UInt64`s under the name `euclid`; the texts run as one more file after all the prelude's. |
| [`Program`](lemmas/Program.antt) | `Gives p f d e vs v`: a function of a program, called on `vs` in the process `p`, returns `v`, prints nothing and leaves the heap and the globals alone, at any larger depth and fuel. `by_script` proves it from a script of `lower`'s `Drive`, and `from-base` brings it from `P` to the process that the binary starts from. `Throws`, `throws` and `throws-base` are the same for a call that ends with an exception. |
| [`Clamp`](lemmas/Clamp.antt), [`Sort3`](lemmas/Sort3.antt) | `clamp-program` and `clamp-is` of `myclamp`; `sort3-program` and `sort3-is` of `sort3`: two small programs, with what they return for every three `Int64`s (#4423). |
| [`Trial`](lemmas/Trial.antt) | Trial division as numbers and as `Int64`s' words: `prime-is` says what `prime` is, `free-all` that divisors up to the square root are enough, `stop` where `d * d <= n` stops although `d * d` wraps. |
| [`Prime`](lemmas/Prime.antt), [`PrimeQuotient`](lemmas/PrimeQuotient.antt), [`Prime32`](lemmas/Prime32.antt) | Three programs with a loop (#4423): `isprime-program` of `isprime`, with `d * d <= n` and with `d <= n ÷ d`, for every `Int64`; and `wrong`, that with an `Int32` counter the first is wrong for `typemax(Int32)`. |
| [`Builtins`](lemmas/Builtins.antt) | `+`, `-`, `*`, `÷`, `%`, `==`, `<`, `!` and a pair, `<=`, and a range's length and elements, as laws of calls (`lower`'s `Calls`), for every process, program and version. `operator` proves such a law from the operator's own outcome. |
| [`BaseCalls`](lemmas/BaseCalls.antt) | The bodies of Base's `x != y` and `x > y`, wherever `==`, `!` and `<` are Verne's. |
| [`Straight`](lemmas/Straight.antt) | `straight`: a function's law from one script, if its body has no loop. `gives-call`: from a function's law to `Program.Gives`. |
| [`Euclid`](lemmas/Euclid.antt) | `gcd-body`: what `mygcd`'s body does, wherever `!=` and `%` are Base's. |
| [`Shortcuts`](lemmas/Shortcuts.antt) | The laws of `!=`, `>`, `mygcd` and `fib` as exact shortcuts of the machine (#4578), one line each: from the call's first statement to where the caller goes on, loops and calls included. |
| [`CountedCalls`](lemmas/CountedCalls.antt) | The same with the number of turns: 7 for `!=`, 5 for `>`, and `15 + 21 * r` for `mygcd`, where `r` is how often its loop goes round (`rounds-of`). |
| [`Digits`](lemmas/Digits.antt) | Numbers and their decimal digits: `digits-of`, Luhn's rule (`valid`, and `one-wrong`, that it notices one wrong digit), and digits in the other order (`turned-is`). |
| [`Luhn`](lemmas/Luhn.antt), [`Reverse`](lemmas/Reverse.antt), [`Root`](lemmas/Root.antt), [`Power`](lemmas/Power.antt) | Four more programs with a loop (#4423), for every `Int64` of their range; `Power.wrong` shows that its range is sharp. |
| [`Integers`](lemmas/Integers.antt), [`Counts`](lemmas/Counts.antt) | Julia's ten integer types as one type, `IntType`: `num T x`, the value of the whole number `x` in `T`, wrapped; `In T x`, that it fits; what the machine's operations do to such values; `by_type`, a law for all ten from one for each. Counting bits. |
| [`Operators`](lemmas/Operators.antt) | The built-in operators as laws of calls over `num T x`, `Bool` and `Char`. Written by `families.ts`, as are the next two. |
| [`Warm`](lemmas/Warm.antt), [`FamilyNames`](lemmas/FamilyNames.antt) | The process that the families' laws are about: the prelude's, with the types of the calls' arguments in its type store; and what Base's names stand for in it. |
| `FamilyOrders`, `FamilyBits`, `FamilyBools`, `FamilyChars`, `FamilyMissing`, `FamilyZeros`, `FamilyCasts`, `FamilyTypes`, with [`Families`](lemmas/Families.antt) and [`Conversions`](lemmas/Conversions.antt) | The families' laws. [LAWS.md](LAWS.md) lists them in words. |
| [`InPrograms`](lemmas/InPrograms.antt) | `Here`, what a law asks of a running program: it has grown from Base, the names in one list `Relies` are still Base's, its methods aren't methods of the called function, and the type store has room. Each `NAME_needs` is a projection of it. |
| `ProgramOrders`, `ProgramBools`, `ProgramChars`, `ProgramMissing` | The families' laws again, for the calls of every program in which `Here` holds: `NAME`, and `NAME-method`, which body the call enters. |
| [`ParsedCalls`](lemmas/ParsedCalls.antt) | A program from its text on, in which `Here` is proved and laws of the families are used: `cmp` called inside a function and at the top level, `isless` in a loop; and the machine's way from the call of `cmp` to the place after it. |

## Families of laws, written by a script

About 1,400 of Base's methods take only numbers, `Bool` and `Char` and are straight code. `bun tools/typescript/src/families.ts`
states and proves their laws, one for all ten integer types (#4423). A law is over whole numbers:

```antt
pub greater : (T : IntType) → (x : ℤ) → (y : ℤ) → In T x → In T y →
  cl.Calls bs0 w0 wm.warm wm.warm (literal nm.greater_v) ((num T x) ∷ (num T y) ∷ []) (bool (ltb_ℤ y x)) 1 8
```

Beside it stands `greater-body`, which holds in every process that keeps the record `greater_needs`: here, that `<` is still
Base's. If the body calls other methods, as `cmp` calls `isless`, the record also has their laws at these arguments. `NAME-body` is
about the method's body once it is entered, not about the call getting to this method. [LAWS.md](LAWS.md) has a row for each law, with all that its record asks for, and a list of the methods that the script was
asked for and couldn't do, with the reason.

To add a method, add a line to `tools/typescript/lib/families/table.ts`, with the result in a form that a reader wants if the code's
own form isn't one, and the call to `calls.txt` beside it if it isn't there. `families.ts codes` then reads from the prelude what
every call of that list enters, writes `codes.json`, says what changed, and writes the laws: also the one thing to run after a change of
Base's text. A wrong entry can't give a wrong law, since the field `is_body` of `NAME-enters` compares it with the prelude. Then ask Julia: `bun tools/typescript/src/families.ts julia > check.jl`.

### In a running program

`Warm` is one written-out process, and no run is proved to reach it. So the laws that a program uses are those of the files
`Program*`. They speak of every process that `Here` describes, whatever types and methods the program has made, and the call makes the
types that it needs. `ParsedCalls` is the example to copy: a program's text, `starts` (it has grown from Base, computed from the
text), a `Here` where the call stands, and then the law.

Four limits, each named in LAWS.md's column "In every program":

- A program with a method of its own for the same function gets no law about that function.
- A method with `where`, or one beside which another method with `where` could apply, has its law at `Warm` only.
- So has a method that reads a type (`typeof`, `convert`, a cast to `T`): `zero`, `iszero`, `iseven` and the others of `FamilyZeros`.
- The script has no laws for loops and floats, or for calls that throw: `cl.Calls` only says what a call returns.

## The files that the build writes

A proof can't keep a value that it has computed, so the values have to stand in a file. `BUILD.bazel` has
[`print`](print/README.md) write them from `lower`'s own compiled source at each build. Nothing is checked in, so nothing can
be out of date: a new file or method of Base needs no change here. The program isn't trusted either. A wrong value makes the
proof beside it fail, `parsesI`, `runsJ` or `finishes`, and `Start` states what they are together.

What grows with Base:

- **A proof for each file and for each group.** A file's parse takes steps that grow with the square of that file's length, and
  a group's run mostly with its statements. So more files give more of these proofs, and hardly larger ones.
- **Three proofs that read all of Base:** `finishes` (`Base.Sys` and the seal), `splits`, and `BaseMethods`' `names-no-main`.
  The largest is `finishes`: 4.2 of the 50 million steps a declaration may take with 19 files, 4.4 with 29. Measure it again
  when Base has grown much.
- **The text.** Each part of a process is printed once, and a group's process names the parts that it shares with earlier ones, so the
  files grow with what the groups add.

A law's own run grows only by the search among the methods of the functions that it calls.

To read them: `bazel build //crates/verne/prelude_laws:parsedprelude`, then `bazel-bin/crates/verne/prelude_laws/lemmas/`.

## Programs proved for every input

Small programs as a person would write them (#4423). Each has a file of its own, which holds the program's text, one theorem about
the run, and one that says in the order of the numbers what the result is.

| Program | What is guaranteed, for all `Int64`s | Theorems | Enters of Base |
|---|---|---|---|
| `myclamp(x, lo, hi)` | It returns `lo` if `x < lo`, else `hi` if `x > hi`, else `x`: so with `lo <= hi` the result lies between the two, and with `lo > hi` it is `lo` for an `x` below `lo` and `hi` for any other. There Base's `clamp`, which looks at `hi` first, differs: `clamp(2, 3, 1)` is 1, `myclamp(2, 3, 1)` is 3. | `clamp-program`, `clamp-is` | `>` |
| `sort3(a, b, c)` | It returns the same three numbers as a tuple, the smallest first. | `sort3-program`, `sort3-is` | `>` |
| `isprime(n)`, with `d * d <= n` | `true` for the primes, `false` for every other number. Above `3037000499 ^ 2` it may take very long. | `isprime-program`, `Trial.prime-is` | none |
| `isprime(n)`, with `d <= n ÷ d` | The same, and `182220030061` steps are always enough. | `isprime-program`, `Trial.prime-is` | none |
| `luhn(n)` | For `n > 0`, whether the digits pass Luhn's check; `true` for every other number. In a number from 0 on, one wrong digit is always noticed. | `luhn-number`, `luhn-notices`, `luhn-negative` | `>` |
| `reversenumber(n)` | For `n >= 0`, the digits in the other order, if that is an `Int64`. | `reverse-every`, `reverse-right` | `>` |
| `introot(n)` | For `n >= 0`, the integer square root. | `introot-program`, `root` | `>` |
| `modpow(b, e, m)` | For `b, e >= 0` and `m` from 1 to `3037000500`, `b ^ e % m`; for the next `m`, an example where it is wrong. | `modpow-program`, `wrong` | `>` |
| `mylcm(a, b)`, as `a * b ÷ mygcd(a, b)` | For `a, b >= 0`, not both 0, the least common multiple if `a * b` is an `Int64`; an example where it isn't. | `lcm-program`, `lcm-is`, `wrong` | `!=` |
| `mylcm2(a, b)`, as `a ÷ mygcd(a, b) * b` | For `a, b >= 0`, not both 0, the least common multiple if that is an `Int64`. | `lcm2-program` | `!=` |
| `fact(n)` and `fib(n)`, which call themselves | From 0 on, as long as `n + 1` calls may be open at once: `n!` and Fibonacci's number `n`, wrapped; right up to 20 and up to 92. | `Recursive.fact-right`, `fib-right`, `fact-program`, `fib-program`, `fac-too-large`, `fibs-too-large` | none |
| `oddnumber(n)`, `average(a, b)`, `average2(a, b)`, `sumto(n)`, `sumto2(n)` | `n % 2 == 1`, `(a + b) ÷ 2`, `a + (b - a) ÷ 2`, `n * (n + 1) ÷ 2` and its repair, from 0 on, with the whole range where each is wrong. | `Formulas.oddnumber-program`, `oddnumber-negative` and so on | none |
| `search(a:z, x)`, binary search in a range, and `search2`, with the middle `lo + (hi - lo) ÷ 2` | From 0 on: the position of `x`, or 0, for fewer than 2^62 elements, and for at most 2^63 - 2; a `BoundsError` for one search at the next length. | `Search.search-program`, `Search.wrong`, `Searches.search-program`, `Searches.wrong` | none |
| `addfrac(a, b, c, d)`, `mulfrac(a, b, c, d)` | From 0 on, with `b` and `d` not 0: the sum and the product of `a/b` and `c/d` in lowest terms, if the two products that `reduced` gets are `Int64`s; an example where they aren't. | `addfrac-program`, `mulfrac-program`, `lowest-is`, `wrong` | `!=` |
| `totient(n)`, whose loop calls `mygcd` | For `n` from 0 to `typemax(Int) - 1`, how many of 1 to `n` have no common divisor but 1 with `n`. | `totient-program` | `!=` |
| `isprime32(n)`, the first with an `Int32` counter | `isprime32(typemax(Int32))` is `false`, though that is a prime. | `wrong` | none |

All also print nothing and leave the heap and the globals alone. The process is the one that every program starts from, with
Base's own methods, and the text is parsed, lowered and run in the proof. Arguments of other types aren't covered.

To add one: `src` is the text, and each way through the body is one line, a `Script` with the answers of its branches
(`dr.into (dr.pick true (dr.pick false dr.finish)) dr.finish`) and the comparison behind each answer. `by_script` makes that a
`Gives` from `P`, and `from-base` brings it to `base_process`.

A program with a loop goes by `lower`'s `Rounds.rounds` and `by_body`; `Prime` is the example to copy. What one writes is what holds
at the loop's head, a number that falls, and a script for each way through a round. An operator that looks at its numbers (`%`, `÷`, `==`)
is a `calc` in the script, with its law from `lower`'s `Operators`.
[docs/proved-programs](../../../docs/proved-programs/README.md) tells it for readers who know no proofs: add a new program there too.

A function that another one calls gets its law as `Program.Does`, from each place that calls it, since the first calls leave their
argument types in the store; the caller's script then has the step `known`. `Gcds` is the example. The more general way is a law for every
process (`lower`'s `Calls`): `Euclid` has `mygcd`'s, and `Fractions` uses it.

## Pitfalls

- **Write `unfolding running`, not `unfolding parsing running`,** in a law that computes from `P`: nothing is parsed there.
- **Name `P` in what computes, `base_process` in what is stated.** A `refl` about `base_process` runs all of Base.
- **`dr.same`, not `refl`, for an equation that speaks of a whole machine.** `refl` writes the machine out first and runs out of stack.
- **`P` is large.** Leave it a name: a goal that shows it unfolded is thousands of lines.

## How it is checked

Everything here is proved. The program that writes the three files is unproved and checked by them; its own tests are in
[`print`](print/README.md). That `P` is `lower`'s `base_process` is `base-is`; that the binary starts from
it is the contract of [`stored`](../stored/README.md)'s `base_process`, which reads it from bytes. That Base's text is
Julia's is checked by the pins of `lower/prelude`. The two texts in `HashPrelude` and `GcdPrelude` aren't the prelude's own.
