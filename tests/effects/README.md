# effects: what Julia's `Base` claims, and which claims are false

Test data for effect inference and its verdicts (#3914, #3920): each of the 198 places in Julia 1.14.0-rc2's
`Base` that claims an effect the compiler doesn't check (`@assume_effects`, the `@_…_meta` hints, a `ccall` with
effects). [`docs/design/claims.md`](../../docs/design/claims.md) says what a verdict is.

## `marks-1.14.0-rc2.tsv`

A line a place, tab-separated, after a line of names:

| Column | What it holds |
|---|---|
| `file`, `line` | In rc2's `base/`; two lines, with a comma, where two hints stand on one definition |
| `function`, `types` | The definition, and its signature's types |
| `on` | `method` (the whole body), `site` (an expression in it) or `ccall` |
| `claims` | The settings claimed, in the order of Julia's `EffectsOverride`; `:foldable` and `:total` are written out, and `terminates_locally` is left out beside `terminates_globally` |
| `state` | `proved`, `refuted` or `open` |
| `fails` | Of a refuted one, `SETTING:NEEDS` for each setting shown false: `alone`, with nothing added, or the function that a program must first add a method to |
| `reach` | Of a refuted one, what a program sees of it in compiled code: `public` (by public functions alone), `internal` (by a call to an internal function), `none`. Of an open one, `C` where what matters is a call into C |
| `issue` | Where the wrong answer is tracked |

| | Rows |
|---|---|
| proved | 5 |
| refuted | 85: 24 alone, 61 only when a program adds a method (49 `getproperty` on a type, #3130; 5 `convert`; 1 each of `indexed_iterate`, `isequal`, `BigFloat`, `rem`, `Int`, `getindex`, `rationalize`) |
| open | 108, of which 19 rest on C |

`refuted` is a counterexample that ran. A setting that isn't in `fails` is open, not true. `open` is no answer: more of
these can be false. The five proofs were made over rc1's compiled code, for the same text; they aren't in this
repository, so a verdict of Verne's has to prove them anew.

## `refuted.jl`

`julia --startup-file=no --compile=min tests/effects/refuted.jl`, with rc2, runs a counterexample for every refuted
row and prints file, line of the method, function, setting and need. Nothing is compiled, so no claim is used, and
a body does what it says. The table's `fails` is this output. Two calls run in a Julia of their own: `codeunit`'s,
which is seen only compiled, and `_gcd`'s, which doesn't end and is stopped after 20 seconds.

## How it is checked

- `tools/typescript/src/effect_marks.test.ts` reads the table: its form, that only what is claimed fails, and the counts
  above.
- By hand on 2026-12-30, on rc2: `refuted.jl` showed the 68 of that day, three runs alike. On
  2026-12-31 it showed all 85, one run.
