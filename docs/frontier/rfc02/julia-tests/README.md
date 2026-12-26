# 400 of Julia's own tests

How many of Julia's own tests does [our definition](../definition) get right?
A lot drew 400 from the 49,032 programs that crutcher/verne#2551 extracts from
Julia 1.14.0-rc1's test files. Each is a script (`in/`); `sample.tsv` says
where it comes from and what it needs.

| | Before | With the exporter as it is now |
|---|---|---|
| right | 161 | **224** |
| stops and says why | 39 | 58 |
| not over after 5 million moves | 0 | 3 |
| differs on purpose: an `IdDict` prints in the order of our object numbers (J0106) | 1 | 1 |
| no whole image, so no answer | 199 | 114 |

**85 of the 199 without an image now have a whole one: 63 are right, 19 stop,
3 run out of moves.** The gain comes from the start of the image. Julia itself
now loads the imports, literal includes and modules that a script begins with,
and the image shows the world after that
([how](../definition/tools/README.md)). Loading is therefore trusted, not run
by the definition. 75 images needed at most 5 million steps of the exporter's
interpreter, 10 more up to 50 million.

## What doesn't count as right

- **21 short traces that wrote nothing.** For scripts without a whole image a
  second pass followed the run only up to the first C function that the
  definition lacks. In 21 of them the definition stopped before it had written
  a byte. That agrees with every program, so it shows nothing. They're among
  the 114, though `table.tsv` has `stops` as their `verdict`: look for
  `prefix` in `prefix_trial`.
- **J0287, a short trace that wrote something wrong:** `false`, `Any` where
  Julia begins with `true`, `Vector`. The script asks type inference about a
  generator that it has just made. The image can't hold that question, and
  the definition answers `Any` by decision (register, F100). For a whole run
  the exporter compares with Julia and had refused this script; for a short
  trace it compared nothing. Now it compares what was written up to the cut,
  and refuses J0287 too. The table shows the state before that repair.
- **J0262 was counted as right by hand in this table.** Script and image number a type
  that the script declares differently (291 and 226), and the comparison goes
  by number. Everything else about the `MethodError` agrees. `review.tsv` has
  both sides. It's one of the 161, too. Since e1afb6687 the comparison allows for
  such numbers inside a type's parameters, and a new run finds J0262 right by
  itself.

## What stops the rest

| Of the 92 with no image at all | |
|---|---|
| `Regex` objects or the PCRE library | 24 |
| GMP or MPFR | 23 |
| over 50 million steps | 11 |
| the interpreter's result differs from Julia's (random numbers, addresses, inference, exceptions) | 11 |
| a global from the setup is changed | 5 |
| a `CodeInfo` object | 5 |
| our lowering: a macro throws, a struct's constructors, a time limit, a syntax error | 12 |
| the exporter crashed | 1 |

49 of the 92 stopped at the step limit at first. A higher limit alone doesn't
free them. With the imports loaded by Julia and up to 50 million steps, 22 of
the 49 stop at `Regex` and 11 still at the limit. So `Regex` is the next step.

The 19 stops of whole images and the 21 silent ones together: `jl_type_intersection`
9, a narrower `jl_matching_methods` 6, `uv_os_tmpdir` 5, `jl_module_names` 4,
and others with one or two each (see `reason`).

## Counting again

`bun count.ts` counts everything above from `table.tsv`. To run the sample
again on the definition beside this folder, with Julia 1.14.0-rc1, its source
at `$SOURCE`, and the evaluator built as [its README](../evaluator/README.md)
says:

```sh
work=$(mktemp -d) && mkdir "$work/in"
for f in in/*.in; do sed -E "s|\.\./src/[0-9a-f]{40}|$SOURCE|g" "$f" > "$work/in/$(basename "$f")"; done
PATIENCE=5000000 MOVES=5000000 bun ../evaluator/count.ts programs "$work/in" \
    --against table.tsv --limit 1800 --out "$work/out" --keep
```

That command has been run on four of the scripts (J0075, J0106, J0262, J0287),
not on all 400. In the measurement the first
exports alone took 4.4 hours of one core, and an export takes 0.9 GB, at worst
2.3 GB. The 10 images above 5 million steps need `PATIENCE=50000000`.

The table was measured with the definition as it was before the 17 repairs in
e1afb6687. With today's, five of the 63 drawn by lot (J0075,
J0108, J0149, J0152, J0213) are exported and right again. The 85 images ran on
the unproved [evaluator](../evaluator).

## The columns of `table.tsv`

`before`, `before_group`: the earlier verdict, and the first reason for a refusal.
`five_million`, `fifty_million`, `prefix_trial`: what each pass of the exporter
gave; empty if it wasn't tried. Only `image` in the first two is a whole image.
`verdict`, `moves`, `reason`: the definition's result and its moves; `raw` is the
verdict before a look by hand. `cap`, `toy_steps`: the exporter's step limit
and steps. `toy_cutoff`: where a short trace was cut. The definition's own stop
is in `reason` and can be another one. `*_s`, `*_KiB`: seconds and memory
peak. `part`: which pass the result comes from. `native_status`, `same_native`:
two runs by Julia, and whether they agree. `output_bytes`: how much the
definition wrote. `heap_words`: the evaluator's heap limit. `extra_moves`,
`extra_reason`, `at_20M_moves`: J0020 with 20 million moves is right; it's not
counted. The other two, J0272 and J0335, weren't tried with more; they needed
an evaluator with a larger heap (`heap_words`).

`steps.tsv`: where ten of the scripts spent their steps before the change.
