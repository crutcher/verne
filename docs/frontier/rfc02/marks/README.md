# What the compiler takes on trust in `Base`

A mark such as `@assume_effects :nothrow` tells Julia's compiler that a function never throws, has no
side effect, or always gives the same answer. The compiler doesn't check it. If it's false, a program
is silently wrong. This folder lists every such mark of Julia 1.14.0-rc2's `Base`, says which are
false, and gives a rule that finds most of the false ones without a proof. For crutcher/verne#3081.

## Run it

```
bun table.ts [--julia BIN] [--base DIR] [--out DIR] [--run]   # the table; --run also runs the programs
julia --startup-file=no rule.jl > out/VERSION/RULE.tsv         # the rule, for the Julia that runs it
bun score.ts [RULE.tsv] [TABLE.tsv]                            # the rule against the table
```

`out/1.14.0-rc2/TABLE.tsv` has one row for each mark: file and line, function, argument types, on what
the mark stands (`method`, `site` for one expression, `ccall`), the promise, whether it takes an `Any`
or a `Type`, how much of the body is C, the state, and what the state rests on.

| State | Meaning |
|---|---|
| `proved` | a theorem over the compiled code covers all that the signature allows |
| `refuted (reachable)` | a program that uses only public functions gets a wrong answer or loses an error or an effect |
| `refuted (internal)` | the same, but only by a direct call to an internal function |
| `refuted (text only)` | the promise is false for some argument, and nothing goes wrong by the mark |
| `C` | the body, or what matters in it, is a call into C |
| `open` | none of these |

The verdicts are in `VERDICTS.tsv`. Each holds only for the text of the definition that it was found
for: when the text changes, the row says so and is open again. The proof cited for
`table_unpack` is in [table-return](../table-return). The other files with `.antt` in the evidence aren't in
this repository.

## For which arguments does a promise hold?

A row that is `open` may still be settled for the arguments that matter. `HOLDS.tsv` says so for the 46
rows whose arguments have fixed types, and `table.ts` puts it into the last two columns: *holds when*, and
*rests on*, which starts with the strongest kind and
then says what that covers, and what the rest is from.

| Kind | What it is |
|---|---|
| `proved` | a theorem on this folder's definition of Julia: for every argument of the named size the call ends, returns, leaves memory as it was, and its answer is a function of its arguments |
| `ran` | the definition without its mark, on rc2, for the arguments that are named |
| `read` | from the text of the definition |

```
julia --startup-file=no when/select.jl > selected.tsv   # the 46 rows
EVAL_WORK=DIR bun when/run.ts 29 30                     # the theorem for these rows, and AnTT's check of it
julia --startup-file=no when/unmarked.jl selected.tsv   # what the compiler finds without the mark
julia --startup-file=no when/strings.jl selected.tsv    # the rows on strings
julia --startup-file=no when/floats.jl selected.tsv 22  # 8, 14, 22 or 42: on every argument
julia --startup-file=no when/edges.jl                   # hostile arguments; the same with --compile=min
```

The theorems are for one size of strings, tuples and symbols each, given in `when/probes.tsv`. A path that
the script can't follow is left open: the proof then covers the others, and `-- Left open:` in it names the
tests that lead there. What it can't follow, by the number of rows that it stops:

| Rows | What stops it |
|---|---|
| 9 | a new object beside an argument that is itself an object: `cmd_gen`, `merge_names`, `diff_names`, `string`, both `repeat`, both `textwidth`, `category_abbrev` |
| 9 | the checker's time or step limit for one normal form, mostly where bits of a word are tested: `rem_internal`, `paynehanek`, `in`, `codeunit`, `Symbol`, `moduleroot`, `category_abbrev`, `category_string`, `length` with two indices |
| 4 | a way that ends in an error: it needs the rivals of the methods that build the error, and a theorem that says "throws" |
| 2 | a result that is a match on a list or on a module's number: `cmp` on symbols, `fullname` |
| 2 | order of floats: that a sum of two squares isn't below 0 (`_hypot`) |
| 1 each | the checker rejects the script's own proof (`_checked_mul_dims`), `SimpleVector` as an argument, a constructor by its type (`Rational{T}`), the thread's random state (`rand_ptls`), memory for the check itself (`_gcd`) |

## Is it complete?

The text and the running Julia are counted separately. `text.jl` parses all of `base/`; `image.jl`
asks every loaded method for its bits, its expressions' flags and its foreign calls' effects.
`table.ts` joins them and prints each difference. On rc2, 198 rows stand for 199 marks in the text
(two marks can stand on one definition) and one set by hand (`_string_n`). All 239 promises in the
image belong to a row, and every row has one. There are more promises than rows because a method with
default or keyword arguments becomes several methods. 214 lines name a form of mark; the 16 without a
row are exports, imports, documentation, comments, an error's text and the body of a macro.

## The rule

`rule.jl` takes one mark away at a time, lets Julia's own inference look at the body for the declared
argument types, and then asks one more thing: **does the promise rely on a call to a public function
which a program can extend for a type of its own?** For example `getproperty(::Type{Mine}, name)`,
which is what `T.name` calls, or `convert`, or `pointer`. The mark stays when a program adds such a
method. Without the mark, Julia would infer the function again; with it, it goes on believing.
Suspect too, for "never throws": an assertion or a type application on a value that the signature
doesn't guarantee.

`PREDICTIONS.md` has what was expected, before the marks were tried. The first version of the rule
didn't look inside marked functions that the body calls; the second does, and `RULE.tsv` is from it.

## Issues

- crutcher/verne#3130: a program's own `getproperty` on a type; it refutes 49 of the 74 rows that are false
- crutcher/verne#2889, crutcher/verne#2890, crutcher/verne#2891, crutcher/verne#3108: the others, with `fieldoffset`,
  `init_hamt` and `__unsafe_string!` in comments there

"False" always means: for some program that Julia accepts. The documentation of `getproperty` doesn't exclude methods on types;
if it did, those 49 rows would be open again.
