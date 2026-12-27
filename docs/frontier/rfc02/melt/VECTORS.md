# Loops over vectors

The two blind scores were **6/20** and **10/20**. The pool held 52 distinct headers. Each draw used a different seed. See the [protocol](README.md#drawing-methods-that-loop-over-a-vector).

## Earlier seventy

Melted among methods with their own loop, **8/9**. Among those touching elements, **2/3**. P numbers are zero-based indices. Only entries with a qualifying edge are shown. Sample numbers start at one.

| ID | Method | Owner (depth) | Edge | Sample | Trips | Reads / writes | Melt |
|---|---|---|---|---|---|---|---|
| P0 | `s` | `s` (1) | 14 → 3 | 13 | 15 | 0 / 0 | yes |
| P1 | `gcds` | `gcds` (1) | 22 → 3 | 25 | 22 | 0 / 0 | yes |
| P2 | `pairs` | `pairs` (1) | 24 → 3 | 13 | 7 | 0 / 0 | yes |
| P2 | `pairs` | `pairs` (1) | 20 → 8 | 13 | 21 | 0 / 0 | yes |
| P5 | `per_round` | `per_round` (1) | 17 → 3 | 13 | 15 | 0 / 0 | yes |
| P11 | `fill_with!` | `fill_with!` (1) | 14 → 2 | 4 | 4 | 0 / 4 | yes |
| P16 | `power` | `power` (1) | 25 → 4 | 4 | 3 | 0 / 0 | yes |
| P17 | `squares` | `squares` (1) | 22 → 10 | 5 | 3 | 0 / 3 | no |
| P31 | `acotd` | `#power_by_squaring#427` (12) | 151 → 141 | 1 | 3 | 0 / 0 | no |
| P39 | `acot` | `#power_by_squaring#427` (11) | 151 → 141 | 1 | 3 | 0 / 0 | no |
| P48 | `sref` | `sref` (1) | 16 → 4 | 8 | 4 | 0 / 0 | yes |
| P49 | `_fill!` | `_fill!` (1) | 17 → 8 | 6 | 5 | 0 / 5 | yes |
| P69 | `resize!` | `_deleteend!` (3) | 45 → 32 | 6 | 4 | 0 / 0 | no |

## Draws

Only the first and third rows are blind. The last column adds follow-ups for the move limit alone.

| Lot | Compiler | Melted | Move limit only | With 12,000 moves |
|---|---|---|---|---|
| First | Prior | 6/20 | 2 | 8/20 |
| First | Repaired | 7/20 | 5 | 12/20 |
| Second | Repaired | 10/20 | 2 | 12/20 |

The numbers after each result are returns / throws before the scoring limit. Failures keep their place. Witnesses give trips and reads / writes up to the screening cutoff. F and S numbers are draw ranks.

| Rank | Method | Source | Trips | R / W | Prior | Repaired |
|---|---|---|---|---|---|---|
| F1 | `uint_map!` | sort.jl:2294 | 3 | 3 / 3 | layout read (0/0) | layout read (0/0) |
| F2 | `_issorted` | sort.jl:1444 | 6 | 12 / 0 | **melt** (8/0) | **melt** (8/0) |
| F3 | `_all` | anyall.jl:207 | 7 | 7 / 0 | **melt** (8/0) | **melt** (8/0) |
| F4 | `setindex!` | array.jl:1063 | 3 | 6 / 3 | opaque branch (1/0) | sample move limit (1/0) |
| F5 | `_collect` | array.jl:780 | 3 | 3 / 3 | attempt 0 (2/0) | layout read (2/0) |
| F6 | `_indexed_allunique` | set.jl:579 | 8 | 8 / 0 | missing indexed_iterate (5/0) | sample move limit (5/0) |
| F7 | `_append!` | array.jl:1447 | 3 | 3 / 3 | attempt 0 (1/0) | missing memoryrefget (1/0) |
| F8 | `issorted` | sort.jl:48 | 7 | 6 / 0 | missing indexed_iterate (8/0) | **melt** (8/0) |
| F9 | `map!` | abstractarray.jl:3520 | 3 | 6 / 3 | block limit (1/0) | block limit (1/0) |
| F10 | `splice!` | array.jl:2091 | 3 | 3 / 3 | attempt 0 (0/1) | attempt 0 (0/1) |
| F11 | `searchsortedfirst` | sort.jl:184 | 4 | 4 / 0 | **melt** (8/0) | **melt** (8/0) |
| F12 | `_collect` | array.jl:688 | 3 | 3 / 3 | attempt 0 (2/0) | layout read (2/0) |
| F13 | `copyto_unaliased!` | abstractarray.jl:1088 | 3 | 3 / 3 | sample move limit (2/0) | sample move limit (2/0) |
| F14 | `searchsortedlast` | sort.jl:203 | 3 | 3 / 0 | **melt** (8/0) | **melt** (8/0) |
| F15 | `isequal` | abstractarray.jl:3099 | 3 | 6 / 0 | opaque branch (2/0) | sample move limit (2/0) |
| F16 | `findnext` | array.jl:2496 | 7 | 7 / 0 | **melt** (8/0) | **melt** (8/0) |
| F17 | `_unsafe_getindex!` | multidimensional.jl:1037 | 5 | 10 / 5 | sample move limit (5/0) | sample move limit (5/0) |
| F18 | `reverse` | array.jl:2274 | 7 | 7 / 7 | attempt 0 (6/0) | object write (6/0) |
| F19 | `_keepat!` | abstractarray.jl:3692 | 7 | 14 / 0 | missing length (3/5) | missing length (3/5) |
| F20 | `_nth` | iterators.jl:1778 | 6 | 6 / 0 | **melt** (8/0) | **melt** (8/0) |


| Rank | Method | Source | Trips | R / W | Repaired |
|---|---|---|---|---|---|
| S1 | `_foldl_impl` | reduce.jl:51 | 6 | 6 / 0 | **melt** (8/0) |
| S2 | `findprev` | array.jl:2694 | 7 | 7 / 0 | **melt** (8/0) |
| S3 | `grow_to!` | array.jl:935 | 3 | 3 / 3 | attempt 15 (1/0) |
| S4 | `mapfilter` | abstractset.jl:640 | 7 | 7 / 0 | **melt** (8/0) |
| S5 | `_findfirst_loop` | tuple.jl:529 | 7 | 7 / 0 | **melt** (8/0) |
| S6 | `_check_valid_region` | reducedim.jl:30 | 7 | 7 / 0 | **melt** (8/0) |
| S7 | `invperm` | combinatorics.jl:286 | 3 | 6 / 3 | object write (2/1) |
| S8 | `mapreduce_impl` | reduce.jl:252 | 4 | 4 / 0 | block limit (5/1) |
| S9 | `_dim_stack_slice!` | abstractarray.jl:3050 | 7 | 7 / 7 | block limit (8/0) |
| S10 | `searchsorted` | sort.jl:221 | 3 | 6 / 0 | **melt** (8/0) |
| S11 | `clamp!` | intfuncs.jl:1526 | 7 | 7 / 7 | **melt** (8/0) |
| S12 | `_prepend!` | array.jl:1538 | 3 | 3 / 3 | attempt 15 (0/0) |
| S13 | `_mapreduce` | reduce.jl:439 | 6 | 6 / 0 | **melt** (7/1) |
| S14 | `_findlast_loop` | tuple.jl:542 | 7 | 7 / 0 | **melt** (8/0) |
| S15 | `filter!` | array.jl:3089 | 7 | 7 / 7 | attempt 15 (2/0) |
| S16 | `cmp` | abstractarray.jl:3112 | 3 | 6 / 0 | sample move limit (2/0) |
| S17 | `_mapreduce_dim` | reducedim.jl:334 | 6 | 6 / 0 | **melt** (8/0) |
| S18 | `sortperm_int_range` | sort.jl:2057 | 3 | 6 / 3 | block limit (1/0) |
| S19 | `map!` | abstractarray.jl:3475 | 3 | 3 / 3 | block limit (1/0) |
| S20 | `issubset` | abstractset.jl:339 | 3 | 6 / 0 | sample move limit (2/0) |

### Earlier repair cases

| Index | Method | Prior | Repaired | Repaired blocks |
|---|---|---|---|---|
| P17 | `squares` | fork limit | layout read | 2048 |
| P40 | `_growend_internal!` | opaque branch | layout read | 2048 |
| P42 | `filter` | attempt 0 | block limit | 2048 |
| P59 | `fld` | fork limit | **melt** | 587 |
| P69 | `resize!` | opaque branch | block limit | 2048 |

## Completed trips
One call per success, using the screen input or earlier census sample. R / W counts elements over all completed trips. The next four columns are means per trip. Single defers state construction. After also joins moves between stops. Checks count outer access bounds branches, reference construction and access branches over all trips. Reloads are totals inside the trips. Identity gives tests inside / outside them. Last is the number of pairs to rebuild once at the handoff.

### Earlier vector loops

| ID | Method | Trips | R / W | Moves | Before | Single | After | Checks | Reloads | Identity | Rebuild |
|---|---|---|---|---|---|---|---|---|---|---|---|
| P11 | `fill_with!` | 4 | 0 / 4 | 85.0 | 2862.8 | 366.8 | 228.3 | 4 / 4 / 4 | 0 | 0 / 0 | 65 |
| P49 | `_fill!` | 5 | 0 / 5 | 142.0 | 4656.2 | 592.2 | 258.4 | 5 / 5 / 5 | 0 | 0 / 0 | 73 |

### First lot, prior compiler

| ID | Method | Trips | R / W | Moves | Before | Single | After | Checks | Reloads | Identity | Rebuild |
|---|---|---|---|---|---|---|---|---|---|---|---|
| F2 | `_issorted` | 6 | 12 / 0 | 181.0 | 6166.3 | 771.7 | 422.0 | 12 / 12 / 12 | 0 | 0 / 0 | 137 |
| F3 | `_all` | 7 | 7 / 0 | 143.0 | 4702.0 | 595.0 | 363.0 | 7 / 7 / 7 | 0 | 0 / 0 | 99 |
| F11 | `searchsortedfirst` | 4 | 4 / 0 | 88.0 | 3157.0 | 382.0 | 207.0 | 4 / 4 / 4 | 0 | 0 / 0 | 157 |
| F14 | `searchsortedlast` | 3 | 3 / 0 | 101.0 | 3495.7 | 456.7 | 230.7 | 3 / 3 / 3 | 0 | 0 / 0 | 141 |
| F16 | `findnext` | 7 | 7 / 0 | 90.0 | 3129.0 | 403.0 | 189.0 | 7 / 7 / 7 | 0 | 0 / 0 | 107 |
| F20 | `_nth` | 6 | 6 / 0 | 184.0 | 6417.8 | 738.8 | 294.7 | 6 / 6 / 6 | 0 | 0 / 0 | 145 |

Follow-up only, with 12,000 moves. F13 **melt** (8/0), F17 **melt** (8/0).

| ID | Method | Trips | R / W | Moves | Before | Single | After | Checks | Reloads | Identity | Rebuild |
|---|---|---|---|---|---|---|---|---|---|---|---|
| F13 | `copyto_unaliased!` | 7 | 7 / 7 | 258.0 | 9301.1 | 1060.0 | 446.0 | 14 / 14 / 14 | 7 | 0 / 0 | 519 |
| F17 | `_unsafe_getindex!` | 7 | 14 / 7 | 300.0 | 10235.4 | 1248.6 | 702.1 | 21 / 21 / 21 | 14 | 0 / 0 | 153 |

### First lot, repaired compiler

| ID | Method | Trips | R / W | Moves | Before | Single | After | Checks | Reloads | Identity | Rebuild |
|---|---|---|---|---|---|---|---|---|---|---|---|
| F2 | `_issorted` | 6 | 12 / 0 | 181.0 | 6159.3 | 764.7 | 415.0 | 12 / 12 / 12 | 0 | 0 / 0 | 137 |
| F3 | `_all` | 7 | 7 / 0 | 143.0 | 4651.6 | 588.1 | 316.6 | 7 / 7 / 7 | 0 | 0 / 0 | 99 |
| F8 | `issorted` | 7 | 6 / 0 | 143.4 | 5246.6 | 586.4 | 298.0 | 6 / 6 / 6 | 0 | 0 / 0 | 131 |
| F11 | `searchsortedfirst` | 4 | 4 / 0 | 88.0 | 3157.0 | 382.0 | 207.0 | 4 / 4 / 4 | 0 | 0 / 0 | 157 |
| F14 | `searchsortedlast` | 3 | 3 / 0 | 101.0 | 3495.7 | 456.7 | 230.7 | 3 / 3 / 3 | 0 | 0 / 0 | 141 |
| F16 | `findnext` | 7 | 7 / 0 | 90.0 | 3129.0 | 403.0 | 189.0 | 7 / 7 / 7 | 0 | 0 / 0 | 107 |
| F20 | `_nth` | 6 | 6 / 0 | 184.0 | 6410.0 | 731.0 | 274.7 | 6 / 6 / 6 | 0 | 0 / 0 | 145 |

Follow-up only, with 12,000 moves. F4 **melt** (8/0), F6 **melt** (8/0), F13 **melt** (8/0), F15 **melt** (8/0), F17 **melt** (8/0).

| ID | Method | Trips | R / W | Moves | Before | Single | After | Checks | Reloads | Identity | Rebuild |
|---|---|---|---|---|---|---|---|---|---|---|---|
| F4 | `setindex!` | 7 | 14 / 7 | 237.0 | 8418.4 | 1007.6 | 491.0 | 21 / 21 / 21 | 14 | 0 / 2 | 137 |
| F6 | `_indexed_allunique` | 21 | 21 / 0 | 145.0 | 4988.2 | 600.0 | 289.4 | 21 / 21 / 21 | 0 | 0 / 0 | 151 |
| F13 | `copyto_unaliased!` | 7 | 7 / 7 | 258.0 | 9294.1 | 1053.0 | 439.0 | 14 / 14 / 14 | 7 | 0 / 0 | 519 |
| F15 | `isequal` | 7 | 14 / 0 | 707.0 | 24249.0 | 2764.0 | 1677.0 | 14 / 14 / 14 | 0 | 0 / 1 | 117 |
| F17 | `_unsafe_getindex!` | 7 | 14 / 7 | 300.0 | 10227.6 | 1240.7 | 661.3 | 21 / 21 / 21 | 14 | 0 / 0 | 153 |

### Second lot, repaired compiler

| ID | Method | Trips | R / W | Moves | Before | Single | After | Checks | Reloads | Identity | Rebuild |
|---|---|---|---|---|---|---|---|---|---|---|---|
| S1 | `_foldl_impl` | 6 | 6 / 0 | 114.0 | 3912.0 | 467.0 | 244.0 | 6 / 6 / 6 | 0 | 0 / 0 | 111 |
| S2 | `findprev` | 7 | 7 / 0 | 90.0 | 3061.0 | 403.0 | 189.0 | 7 / 7 / 7 | 0 | 0 / 0 | 99 |
| S4 | `mapfilter` | 7 | 7 / 0 | 119.0 | 3885.0 | 498.0 | 233.0 | 7 / 7 / 7 | 0 | 0 / 0 | 81 |
| S5 | `_findfirst_loop` | 7 | 7 / 0 | 142.0 | 4522.1 | 589.0 | 280.6 | 7 / 7 / 7 | 0 | 0 / 0 | 79 |
| S6 | `_check_valid_region` | 7 | 7 / 0 | 110.0 | 3755.0 | 444.0 | 290.0 | 7 / 7 / 7 | 0 | 0 / 0 | 119 |
| S10 | `searchsorted` | 3 | 6 / 0 | 157.0 | 5378.3 | 704.7 | 366.7 | 6 / 6 / 6 | 0 | 0 / 0 | 228 |
| S11 | `clamp!` | 7 | 7 / 7 | 221.0 | 7332.7 | 933.7 | 519.6 | 14 / 14 / 14 | 0 | 0 / 0 | 113 |
| S13 | `_mapreduce` | 6 | 6 / 0 | 152.0 | 6149.0 | 583.0 | 195.0 | 6 / 6 / 6 | 0 | 0 / 0 | 239 |
| S14 | `_findlast_loop` | 7 | 7 / 0 | 111.0 | 3710.9 | 488.7 | 251.6 | 7 / 7 / 7 | 0 | 0 / 0 | 87 |
| S17 | `_mapreduce_dim` | 6 | 6 / 0 | 118.0 | 4093.0 | 479.0 | 246.0 | 6 / 6 / 6 | 0 | 0 / 0 | 119 |

Follow-up only, with 12,000 moves. S16 **melt** (8/0), S20 **melt** (8/0).

| ID | Method | Trips | R / W | Moves | Before | Single | After | Checks | Reloads | Identity | Rebuild |
|---|---|---|---|---|---|---|---|---|---|---|---|
| S16 | `cmp` | 7 | 14 / 0 | 707.0 | 24309.0 | 2764.0 | 1687.0 | 14 / 14 / 14 | 0 | 0 / 0 | 147 |
| S20 | `issubset` | 7 | 14 / 0 | 440.0 | 15369.0 | 1694.0 | 762.0 | 14 / 14 / 14 | 0 | 0 / 0 | 155 |

See [checks inside the loop](README.md#checks-inside-the-loop) for the comparison with Julia.
