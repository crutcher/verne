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

- crutcher/verne#3130: a program's own `getproperty` on a type; it refutes 49 of the 68 rows that are false
- crutcher/verne#2889, crutcher/verne#2890, crutcher/verne#2891, crutcher/verne#3108: the others, with `fieldoffset`,
  `init_hamt` and `__unsafe_string!` in comments there

"False" always means: for some program that Julia accepts. The documentation of `getproperty` doesn't exclude methods on types;
if it did, those 49 rows would be open again.
