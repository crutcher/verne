# The wide graphs

The first stop is the old printer's first diagnostic. It wrote no blind function.
Each new function passed its Rattle build, loaded the checked graph and
matched every comparison. A case compares the count and the whole state at
one input and budget. Moves and heap changes count the reference trace once
per input, regardless of the number of budgets. See [README.md](README.md).

## Blind draw

| Row | Method | Blocks | First stop | Printed | Proved | Cases | Moves | Heap changes | Aliased inputs |
|---:|---|---:|---|---|---|---:|---:|---:|---:|
| 1 | `_deletebeg!` | 1195 | expect no premises | yes | yes | 68 | 4040 | 12 | 0 |
| 3 | `__safe_setindex!` | 13 | expect no premises | yes | yes | 62 | 93 | 6 | 0 |
| 4 | `total` | 119 | expect no premises | yes | yes | 56 | 2096 | 0 | 0 |
| 5 | `getindex` | 72 | expect no premises | yes | yes | 56 | 362 | 0 | 0 |
| 6 | `add_to!` | 285 | expect no premises | yes | yes | 112 | 5028 | 28 | 3 |
| 7 | `sfield` | 97 | expect one heap | yes | yes | 98 | 732 | 21 | 0 |
| 9 | `f` | 299 | expect one heap | yes | yes | 56 | 1549 | 0 | 0 |
| 10 | `_deleteend!` | 1152 | expect no premises | yes | yes | 56 | 3778 | 6 | 0 |
| 11 | `Channel` | 390 | expect one heap | yes | yes | 170 | 2132 | 65 | 0 |
| 13 | `PairBox` | 2 | expect one heap | yes | yes | 32 | 8 | 8 | 0 |
| 14 | `steprange_last` | 258 | expect one heap | yes | yes | 56 | 1361 | 0 | 0 |
| 15 | `has_offset_axes` | 11 | expect one heap | yes | yes | 56 | 80 | 0 | 0 |
| 16 | `Typeof` | 8 | expect one heap | yes | yes | 56 | 56 | 0 | 0 |
| 17 | `_any_tuple` | 5 | expect one heap | yes | yes | 44 | 20 | 0 | 0 |
| 19 | `uabs` | 109 | expect one heap | yes | yes | 56 | 848 | 0 | 0 |
| 20 | `rem` | 3 | expect one heap | yes | yes | 40 | 16 | 0 | 0 |
| 21 | `to_shape` | 2 | expect one heap | yes | yes | 32 | 8 | 0 | 0 |
| 22 | `typemax` | 5 | expect one heap | yes | yes | 56 | 32 | 0 | 0 |
| 23 | `unsigned` | 59 | expect no premises | yes | yes | 56 | 464 | 0 | 0 |
| 24 | `_zip_iterate_all` | 5 | expect no premises | yes | yes | 56 | 32 | 0 | 0 |
| 25 | `toUInt64` | 33 | expect one heap | yes | yes | 56 | 144 | 0 | 0 |
| 26 | `combine_styles` | 19 | expect one heap | yes | yes | 56 | 144 | 0 | 0 |
| 27 | `copysign` | 12 | expect one heap | yes | yes | 56 | 80 | 0 | 0 |
| 29 | `_fpint` | 5 | expect one heap | yes | yes | 56 | 32 | 0 | 0 |
| 30 | `>=` | 6 | expect one heap | yes | yes | 56 | 40 | 0 | 0 |
| | **Total** | 4164 | | 25 | 25 | 1554 | 23175 | 146 | 3 |

## Controls

| Row | Method | Blocks | First stop | Printed | Proved | Cases | Moves | Heap changes | Aliased inputs |
|---:|---|---:|---|---|---|---:|---:|---:|---:|
| 1 | `s` | 38 | — | yes | yes | 224 | 3872 | 0 | 0 |
| 2 | `gcds` | 47 | — | yes | yes | 224 | 8155 | 0 | 0 |
| 3 | `pairs` | 56 | — | yes | yes | 224 | 4138 | 0 | 0 |
| 4 | `>` | 6 | — | yes | yes | 224 | 160 | 0 | 0 |
| 5 | `*` | 3 | — | yes | yes | 160 | 64 | 0 | 0 |
| 6 | `per_round` | 90 | — | yes | yes | 512 | 5168 | 144 | 0 |
| 7 | `f` | 24 | — | yes | yes | 224 | 496 | 0 | 0 |
| 8 | `two_boxes` | 60 | — | yes | yes | 416 | 1888 | 96 | 0 |
| 9 | `raise_word` | 2 | — | yes | yes | 128 | 32 | 0 | 0 |
| 10 | `g` | 6 | — | yes | yes | 224 | 160 | 0 | 0 |
| | **Total** | 332 | | 10 | 10 | 2560 | 24133 | 240 | 0 |
