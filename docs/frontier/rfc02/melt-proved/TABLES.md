# Checked methods

See the [scoring rules](DETAILS.md#scoring). Wire includes partial graphs. Accept requires a melt.
Half includes throws. Normal counts ordinary returns. Bound gives a store capacity in cells.

## Ten controls

10 melted, 10 accepted, 10 accepted through the last move on at least half, 9 with ordinary returns on at least half.
Including partial graphs, 10 passed the wire check and 10 both passed and reached the last move on at least half.
Accepted melts total 117017 certificate bytes, 17.917 s to emit and 4.661 s to check.

| # | Method | Melt | Wire | Accept | Half | Normal | Returns | Throws | Blocks | Bound | Cert B | Emit s | Check s | Wall s | First stop |
| --- | --- | --- | --- | --- | --- | --- | --- | --- | --- | --- | --- | --- | --- | --- | --- |
| 1 | `s` | yes | yes | yes | yes | yes | 32 | 0 | 38 | – | 16053 | 2.117 | 1.17 | 7.699 | – |
| 2 | `gcds` | yes | yes | yes | yes | yes | 32 | 0 | 47 | – | 18208 | 2.309 | 0.859 | 10.771 | – |
| 3 | `pairs` | yes | yes | yes | yes | yes | 32 | 0 | 56 | – | 21562 | 2.116 | 0.532 | 7.248 | – |
| 4 | `>` | yes | yes | yes | yes | yes | 32 | 0 | 6 | – | 2713 | 1.523 | 0.151 | 3.621 | – |
| 5 | `*` | yes | yes | yes | yes | yes | 32 | 0 | 3 | – | 635 | 1.043 | 0.033 | 3.215 | – |
| 6 | `per_round` | yes | yes | yes | yes | yes | 32 | 0 | 90 | – | 23460 | 2.107 | 0.591 | 7.989 | – |
| 7 | `f` | yes | yes | yes | yes | yes | 32 | 0 | 24 | – | 12043 | 2.098 | 0.647 | 5.106 | – |
| 8 | `two_boxes` | yes | yes | yes | yes | yes | 32 | 0 | 60 | – | 18698 | 1.873 | 0.23 | 5.08 | – |
| 9 | `raise_word` | yes | yes | yes | yes | no | 0 | 32 | 2 | – | 161 | 1.265 | 0.032 | 2.93 | – |
| 10 | `g` | yes | yes | yes | yes | yes | 32 | 0 | 6 | – | 3484 | 1.466 | 0.416 | 3.774 | – |

## First draw

25 melted, 25 accepted, 25 accepted through the last move on at least half, 18 with ordinary returns on at least half.
Including partial graphs, 30 passed the wire check and 26 both passed and reached the last move on at least half.
Accepted melts total 1470483 certificate bytes, 50.258 s to emit and 13.514 s to check.

| # | Method | Melt | Wire | Accept | Half | Normal | Returns | Throws | Blocks | Bound | Cert B | Emit s | Check s | Wall s | First stop |
| --- | --- | --- | --- | --- | --- | --- | --- | --- | --- | --- | --- | --- | --- | --- | --- |
| 1 | `collect_to!` | yes | yes | yes | yes | no | 0 | 8 | 7 | – | 1324 | 1.415 | 0.043 | 3.534 | – |
| 2 | `fill_with!` | yes | yes | yes | yes | yes | 8 | 0 | 133 | 12 | 61541 | 1.969 | 0.515 | 5.062 | – |
| 3 | `reverse!` | yes | yes | yes | yes | yes | 4 | 4 | 1570 | 12 | 521638 | 6.888 | 2.798 | 14.936 | – |
| 4 | `_iterate_abstractarray` | yes | yes | yes | yes | yes | 8 | 0 | 92 | – | 32990 | 2.056 | 0.332 | 4.929 | – |
| 5 | `swap_first!` | yes | yes | yes | yes | yes | 4 | 4 | 335 | 12 | 99226 | 1.96 | 0.386 | 5.151 | – |
| 6 | `axes1` | yes | yes | yes | yes | yes | 8 | 0 | 43 | – | 12136 | 1.369 | 0.116 | 3.401 | – |
| 7 | `power` | yes | yes | yes | yes | yes | 8 | 0 | 282 | – | 77475 | 2.521 | 0.888 | 7.995 | – |
| 8 | `squares` | no | yes | no | no | no | 1 | 0 | 2048 | – | 699628 | 10.234 | 3.372 | 20.49 | `opaque test at squares@16 > push!@21 > _push!@2 > _growend!@36 > _growend_internal!@113 > !==@7` |
| 9 | `dec` | no | yes | no | no | no | 0 | 0 | 2048 | – | 705997 | 12.291 | 4.498 | 22.1 | `opaque test at dec@10 > ndigits@34 > diff_names@16 > sym_in@17 > iterate@12 > getindex@4` |
| 10 | `ndigits0zpb` | yes | yes | yes | yes | no | 2 | 6 | 1158 | – | 340516 | 6.341 | 2.351 | 12.192 | – |
| 11 | `__throw_gcd_overflow` | yes | yes | yes | yes | no | 0 | 8 | 46 | – | 14161 | 1.466 | 0.103 | 3.699 | – |
| 12 | `_throw_argerror` | yes | yes | yes | yes | no | 0 | 8 | 4 | – | 467 | 1.203 | 0.036 | 2.897 | – |
| 13 | `unchecked_oneto` | yes | yes | yes | yes | yes | 8 | 0 | 13 | – | 2879 | 1.345 | 0.04 | 3.17 | – |
| 14 | `StepRange` | yes | yes | yes | yes | no | 3 | 5 | 375 | – | 203700 | 2.952 | 0.907 | 7.383 | – |
| 15 | `Box` | yes | yes | yes | yes | yes | 8 | 0 | 2 | – | 435 | 1.169 | 0.045 | 2.726 | – |
| 16 | `trunc` | yes | yes | yes | yes | no | 0 | 8 | 71 | – | 20776 | 1.687 | 0.546 | 5.757 | – |
| 17 | `_any_tuple` | yes | yes | yes | yes | no | 0 | 8 | 3 | – | 393 | 1.263 | 0.062 | 3.123 | – |
| 18 | `<` | yes | yes | yes | yes | yes | 8 | 0 | 3 | – | 1096 | 1.309 | 0.047 | 2.925 | – |
| 19 | `firstindex` | yes | yes | yes | yes | yes | 8 | 0 | 56 | – | 27706 | 1.832 | 0.439 | 4.63 | – |
| 20 | `eachindex` | yes | yes | yes | yes | yes | 8 | 0 | 47 | – | 13150 | 1.525 | 0.237 | 3.744 | – |
| 21 | `midpoint` | yes | yes | yes | yes | yes | 8 | 0 | 16 | – | 9198 | 1.998 | 2.444 | 6.608 | – |
| 22 | `acotd` | no | yes | no | no | no | 0 | 0 | 2048 | – | 813985 | 14.748 | 7.557 | 24.784 | `fork limit at acotd@3 > acot@3 > inv@7 > float@2 > AbstractFloat@2 > Float64@2` |
| 23 | `UInt64` | yes | yes | yes | yes | yes | 8 | 0 | 38 | – | 11861 | 1.534 | 0.056 | 3.308 | – |
| 24 | `top_set_bit` | yes | yes | yes | yes | yes | 8 | 0 | 33 | – | 14386 | 1.909 | 0.441 | 4.377 | – |
| 25 | `length` | yes | yes | yes | yes | yes | 8 | 0 | 5 | – | 1202 | 1.074 | 0.043 | 2.69 | – |
| 26 | `+%` | yes | yes | yes | yes | yes | 8 | 0 | 3 | – | 635 | 1.211 | 0.035 | 3.281 | – |
| 27 | `_string_n` | no | yes | no | no | no | 8 | 0 | 79 | – | 32815 | 2.129 | 0.995 | 5.285 | `fork limit at _string_n@4` |
| 28 | `bswap` | yes | yes | yes | yes | yes | 8 | 0 | 3 | – | 1031 | 1.243 | 0.414 | 3.524 | – |
| 29 | `-` | yes | yes | yes | yes | yes | 8 | 0 | 3 | – | 561 | 1.019 | 0.19 | 2.812 | – |
| 30 | `acot` | no | yes | no | no | no | 0 | 0 | 2048 | – | 807055 | 15.804 | 5.304 | 23.567 | `fork limit at acot@3 > inv@7 > float@2 > AbstractFloat@2 > Float64@2` |

First stops by row number

* `opaque test` — 8, 9
* `fork limit` — 22, 27, 30

## Second draw

25 melted, 25 accepted, 25 accepted through the last move on at least half, 20 with ordinary returns on at least half.
Including partial graphs, 30 passed the wire check and 25 both passed and reached the last move on at least half.
Accepted melts total 726944 certificate bytes, 40.379 s to emit and 10.232 s to check.

| # | Method | Melt | Wire | Accept | Half | Normal | Returns | Throws | Blocks | Bound | Cert B | Emit s | Check s | Wall s | First stop |
| --- | --- | --- | --- | --- | --- | --- | --- | --- | --- | --- | --- | --- | --- | --- | --- |
| 1 | `_growend_internal!` | no | yes | no | no | no | 0 | 1 | 2048 | – | 640135 | 9.604 | 4.534 | 18.504 | `opaque test at _growend_internal!@79` |
| 2 | `setindex!` | yes | yes | yes | yes | yes | 6 | 2 | 92 | 12 | 43258 | 1.709 | 0.277 | 4.141 | – |
| 3 | `filter` | no | yes | no | no | no | 0 | 0 | 1416 | – | 129539 | 3.666 | 0.969 | 7.037 | `fork limit at filter@8 > Array@6 > GenericMemory@2` |
| 4 | `put_second!` | yes | yes | yes | yes | yes | 7 | 1 | 168 | 12 | 61157 | 1.854 | 0.409 | 4.871 | – |
| 5 | `pop!` | yes | yes | yes | yes | yes | 7 | 1 | 1280 | – | 290339 | 4.911 | 2.458 | 12.847 | – |
| 6 | `at_index` | yes | yes | yes | yes | yes | 6 | 2 | 74 | – | 28651 | 1.699 | 0.821 | 4.603 | – |
| 7 | `afoldl` | yes | yes | yes | yes | yes | 8 | 0 | 20 | – | 4956 | 1.539 | 0.539 | 3.749 | – |
| 8 | `_evalpoly` | yes | yes | yes | yes | no | 0 | 8 | 22 | – | 5725 | 1.556 | 0.306 | 3.491 | – |
| 9 | `sref` | yes | yes | yes | yes | yes | 8 | 0 | 124 | – | 35358 | 2.024 | 1 | 5.47 | – |
| 10 | `_fill!` | yes | yes | yes | yes | yes | 8 | 0 | 516 | 12 | 166551 | 2.856 | 2.06 | 10.136 | – |
| 11 | `require_one_based_indexing` | yes | yes | yes | yes | no | 0 | 8 | 15 | – | 3383 | 1.306 | 0.238 | 3.17 | – |
| 12 | `_throw_boundserror_indices` | yes | yes | yes | yes | no | 0 | 8 | 27 | – | 8009 | 0.926 | 0.689 | 2.717 | – |
| 13 | `Sum` | yes | yes | yes | yes | yes | 8 | 0 | 2 | – | 435 | 1.135 | 0.26 | 2.662 | – |
| 14 | `RefValue` | yes | yes | yes | yes | yes | 8 | 0 | 9 | – | 1789 | 1.115 | 0.039 | 2.838 | – |
| 15 | `BoundsError` | yes | yes | yes | yes | yes | 8 | 0 | 19 | – | 4799 | 1.228 | 0.033 | 2.889 | – |
| 16 | `oneunit` | yes | yes | yes | yes | no | 0 | 8 | 3 | – | 332 | 1.247 | 0.044 | 2.806 | – |
| 17 | `\|` | yes | yes | yes | yes | yes | 8 | 0 | 3 | – | 635 | 1.018 | 0.033 | 2.457 | – |
| 18 | `rem` | yes | yes | yes | yes | yes | 8 | 0 | 130 | – | 49873 | 1.983 | 0.583 | 4.977 | – |
| 19 | `ndims` | yes | yes | yes | yes | yes | 8 | 0 | 4 | – | 623 | 1.26 | 0.046 | 3.129 | – |
| 20 | `fld` | no | yes | no | no | no | 0 | 0 | 587 | – | 160559 | 2.945 | 1.372 | 8.079 | `fork limit at fld@3 > div@41 > _sdiv_nocheck@17` |
| 21 | `xor` | yes | yes | yes | yes | yes | 8 | 0 | 3 | – | 624 | 1.453 | 0.047 | 3.379 | – |
| 22 | `isempty` | yes | yes | yes | yes | yes | 8 | 0 | 13 | – | 4912 | 1.437 | 0.068 | 3.364 | – |
| 23 | `_memory_offset` | no | yes | no | no | no | 0 | 0 | 7 | – | 1859 | 1.476 | 0.064 | 4.461 | `definition stop a method whose code this image doesn't have: _to_linear_index at _memory_offset@5` |
| 24 | `elsize` | yes | yes | yes | yes | no | 0 | 8 | 4 | – | 696 | 1.473 | 0.041 | 3.312 | – |
| 25 | `is_top_bit_set` | yes | yes | yes | yes | yes | 8 | 0 | 6 | – | 2023 | 1.304 | 0.038 | 2.902 | – |
| 26 | `-` | yes | yes | yes | yes | yes | 8 | 0 | 3 | – | 652 | 1.247 | 0.042 | 3.265 | – |
| 27 | `size` | yes | yes | yes | yes | yes | 8 | 0 | 3 | – | 594 | 1.18 | 0.038 | 2.741 | – |
| 28 | `toInt64` | yes | yes | yes | yes | yes | 8 | 0 | 33 | – | 10949 | 1.647 | 0.078 | 3.712 | – |
| 29 | `&` | yes | yes | yes | yes | yes | 8 | 0 | 3 | – | 621 | 1.272 | 0.045 | 3.142 | – |
| 30 | `resize!` | no | yes | no | no | no | 1 | 0 | 2048 | – | 689487 | 9.896 | 3.539 | 16.778 | `opaque test at resize!@2 > #resize!#90@30 > _growend!@36 > _growend_internal!@79` |

First stops by row number

* `opaque test` — 1, 30
* `fork limit` — 3, 20
* `definition stop a method whose code this image doesn't have: _to_linear_index` — 23

## Blind draw

25 melted, 25 accepted, 25 accepted through the last move on at least half, 22 with ordinary returns on at least half.
Including partial graphs, 30 passed the wire check and 26 both passed and reached the last move on at least half.
Accepted melts total 1307079 certificate bytes, 47.430 s to emit and 11.006 s to check.

| # | Method | Melt | Wire | Accept | Half | Normal | Returns | Throws | Blocks | Bound | Cert B | Emit s | Check s | Wall s | First stop |
| --- | --- | --- | --- | --- | --- | --- | --- | --- | --- | --- | --- | --- | --- | --- | --- |
| 1 | `_deletebeg!` | yes | yes | yes | yes | yes | 7 | 1 | 1195 | – | 315977 | 3.398 | 1.397 | 10.052 | – |
| 2 | `_push!` | no | yes | no | no | no | 8 | 0 | 2048 | 12 | 692478 | 9.816 | 3.237 | 16.211 | `opaque test at _push!@2 > _growend!@36 > _growend_internal!@79` |
| 3 | `__safe_setindex!` | yes | yes | yes | yes | yes | 7 | 1 | 13 | 12 | 13492 | 1.532 | 0.06 | 3.366 | – |
| 4 | `total` | yes | yes | yes | yes | yes | 8 | 0 | 119 | – | 46333 | 1.722 | 0.494 | 5.402 | – |
| 5 | `getindex` | yes | yes | yes | yes | yes | 6 | 2 | 72 | – | 27019 | 1.549 | 0.164 | 3.718 | – |
| 6 | `add_to!` | yes | yes | yes | yes | yes | 8 | 0 | 285 | 12 | 94784 | 2.241 | 0.632 | 8.521 | – |
| 7 | `sfield` | yes | yes | yes | yes | yes | 8 | 0 | 97 | – | 28187 | 1.889 | 0.562 | 4.876 | – |
| 8 | `_gcd` | no | yes | no | no | no | 0 | 0 | 6 | – | 1267 | 1.691 | 0.06 | 3.725 | `fork limit at _gcd@3 > trailing_zeros@3` |
| 9 | `f` | yes | yes | yes | yes | yes | 7 | 1 | 299 | – | 84868 | 2.673 | 1.623 | 7.522 | – |
| 10 | `_deleteend!` | yes | yes | yes | yes | yes | 7 | 1 | 1152 | – | 253785 | 4.936 | 1.998 | 12.991 | – |
| 11 | `Channel` | yes | yes | yes | yes | yes | 8 | 0 | 390 | – | 178451 | 2.615 | 0.507 | 7.688 | – |
| 12 | `try_yieldto` | no | yes | no | no | no | 0 | 0 | 2 | – | 112 | 1.179 | 0.272 | 3.293 | `opaque test at try_yieldto@1` |
| 13 | `PairBox` | yes | yes | yes | yes | yes | 8 | 0 | 2 | – | 512 | 1.163 | 0.035 | 2.93 | – |
| 14 | `steprange_last` | yes | yes | yes | yes | yes | 7 | 1 | 258 | – | 162529 | 2.892 | 1.072 | 8.111 | – |
| 15 | `has_offset_axes` | yes | yes | yes | yes | no | 0 | 8 | 11 | – | 2260 | 1.5 | 0.338 | 4.19 | – |
| 16 | `Typeof` | yes | yes | yes | yes | yes | 8 | 0 | 8 | – | 1967 | 1.454 | 0.438 | 3.779 | – |
| 17 | `_any_tuple` | yes | yes | yes | yes | yes | 8 | 0 | 5 | – | 711 | 1.25 | 0.034 | 3.016 | – |
| 18 | `&` | no | yes | no | no | no | 0 | 0 | 39 | – | 11422 | 1.714 | 0.11 | 3.974 | `definition stop a method whose code this image doesn't have: rem at &@4` |
| 19 | `uabs` | yes | yes | yes | yes | yes | 8 | 0 | 109 | – | 33602 | 1.744 | 0.486 | 4.944 | – |
| 20 | `rem` | yes | yes | yes | yes | yes | 8 | 0 | 3 | – | 6291 | 1.572 | 0.058 | 3.376 | – |
| 21 | `to_shape` | yes | yes | yes | yes | yes | 8 | 0 | 2 | – | 181 | 1.333 | 0.035 | 3.027 | – |
| 22 | `typemax` | yes | yes | yes | yes | yes | 8 | 0 | 5 | – | 1145 | 1.317 | 0.064 | 3.075 | – |
| 23 | `unsigned` | yes | yes | yes | yes | yes | 8 | 0 | 59 | – | 22476 | 1.828 | 0.308 | 4.575 | – |
| 24 | `_zip_iterate_all` | yes | yes | yes | yes | no | 0 | 8 | 5 | – | 603 | 1.282 | 0.036 | 3.062 | – |
| 25 | `toUInt64` | yes | yes | yes | yes | yes | 8 | 0 | 33 | – | 10421 | 1.348 | 0.047 | 2.926 | – |
| 26 | `combine_styles` | yes | yes | yes | yes | yes | 8 | 0 | 19 | – | 10425 | 1.729 | 0.197 | 3.82 | – |
| 27 | `copysign` | yes | yes | yes | yes | yes | 8 | 0 | 12 | – | 7558 | 1.687 | 0.282 | 3.661 | – |
| 28 | `copyto!` | no | yes | no | no | no | 0 | 3 | 1698 | 12 | 584240 | 8.378 | 2.335 | 18.053 | `definition stop a method whose code this image doesn't have: * at copyto!@3 > _copyto_impl!@109 > unsafe_copyto!@25 > unsafe_convert@23` |
| 29 | `_fpint` | yes | yes | yes | yes | no | 0 | 8 | 5 | – | 817 | 1.381 | 0.043 | 3.186 | – |
| 30 | `>=` | yes | yes | yes | yes | yes | 8 | 0 | 6 | – | 2685 | 1.395 | 0.096 | 3.244 | – |

First stops by row number

* `opaque test` — 2, 12
* `fork limit` — 8
* `definition stop a method whose code this image doesn't have: rem` — 18
* `definition stop a method whose code this image doesn't have: *` — 28
