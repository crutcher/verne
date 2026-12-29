# Which stops come first?

Vector literals lead on the 30 rules. Structs have the widest reach in
the conformance set among the specific forms that stopped a rule.
Order by the number of first stops in the final column of
[the baseline](../TABLE.md), breaking ties by conformance files with
matching syntax. Each row targets one kind of change. A hit can already
work or still need other changes. Only a rerun can count new answers.

| First obstacle on the source route | First stops | Syntax in 30 rules | Syntax in 599 run files |
|---|---:|---:|---:|
| Vector literal | 4 | 7 | 0 |
| Struct definition | 3 | 3 | 140 |
| Method with `where` or a type application on an argument | 3 | 5 | 61 |
| Cannot exclude a method, using direct tuple printing as a proxy | 3 | 12 | 45 |
| `try` with `catch` or `finally` | 2 | 2 | 24 |
| Positional default | 2 | 2 | 23 |
| Named tuple literal | 2 | 2 | 9 |
| Closure or nested method | 1 | 1 | 23 |
| Parametric alias | 1 | 1 | 2 |
| Method inside a loop | 1 | 1 | 2 |
| Missing `//` binding | 1 | 1 | 0 |
| Broadcast | 1 | 2 | 0 |
| Missing `sum` binding | 1 | 1 | 0 |

The first column of counts partitions the 25 stops. The syntax columns
overlap. For example, `update_index_once` also needs a vector.
Two of the three struct cases also extend a qualified function with
a parametric signature. `repeated_index_update` also broadcasts.
Two guard stops print pairs or triples of floats. The third,
`tuple_of_unions`, prints booleans. The scan cannot tell which call
needs a missing method.

## Broader counts

- Method definitions occur in 15 rules and 283 run files. In the latter,
  127 use typed arguments, 19 qualified names, 15 keyword lists and 9
  unpacked arguments. The two default rules include one unpacked argument.
  The closure marker includes arrows, anonymous functions and nested
  method definitions. It does not test capture.
- In the run files, 21 use `catch` and 6 use `finally`. Some use both.
  The 9 named tuple literals rise to 40 files when references to
  `NamedTuple` also count.
- Among the other missing names in the Verne columns, `NTuple` appears in
  2 rules and 0 run files, `eltype` in 1 and 0, and `Vararg` in 1 and 1.
  Seeing a symbol says nothing about its binding.

## Repeat

Set `RC2` to Julia 1.14.0-rc2 and `MAIN` to a checkout of `548b2f3d1`.
Run from the research root. Add `--files` to see the hits per file.

```sh
nice -n 19 bun docs/frontier/rfc02/rules/source/scan.ts "$MAIN"
```

The script reads each `tests/conformance/run/*.jl` once. This revision
has 599 such files. Fifteen are rules. The other 15 rules live under
`unsupported/`. Julia's `Meta.parseall` reports errors for four
`labelled_*` files and three `parse_error*` files. All seven stay in
the denominator with no feature hits.

The scan walks expressions before macro expansion. It skips quoted
code. It treats brackets after a capitalized name or a type application
as a typed vector, which can mistake indexing for construction.
Tuple printing counts a tuple expression passed directly to `print`,
`println` or `show`. It misses results reached through a variable or call.
