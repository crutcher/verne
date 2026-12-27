# Graph sizes and outcomes

See the [measurement rules](README.md).

## The same forty after each change

Each cell gives the result, then blocks/instructions. A yes requires every arm to pass.

| Row | Method | Header | Store | Widen | Lists | Numbers |
| --- | --- | --- | --- | --- | --- | --- |
| C1 | `s` | yes 84/2179 | yes 84/2179 | yes 38/1385 | yes 38/1385 | yes 38/1385 |
| C2 | `gcds` | yes 1018/29943 | yes 1018/29943 | yes 47/1801 | yes 47/1801 | yes 47/1801 |
| C3 | `pairs` | yes 545/17009 | yes 545/17009 | yes 56/2407 | yes 56/2407 | yes 56/2407 |
| C4 | `>` | yes 8/153 | yes 8/153 | yes 6/207 | yes 6/207 | yes 6/207 |
| C5 | `*` | yes 3/46 | yes 3/46 | yes 3/59 | yes 3/59 | yes 3/59 |
| C6 | `per_round` | yes 137/3752 | yes 137/3752 | yes 90/3189 | yes 90/3189 | yes 90/3189 |
| C7 | `f` | yes 27/552 | yes 27/552 | yes 24/738 | yes 24/738 | yes 24/738 |
| C8 | `two_boxes` | yes 60/1576 | yes 60/1576 | yes 60/1965 | yes 60/1965 | yes 60/1965 |
| C9 | `raise_word` | yes 2/18 | yes 2/18 | yes 2/28 | yes 2/28 | yes 2/28 |
| C10 | `g` | yes 6/108 | yes 6/108 | yes 6/139 | yes 6/139 | yes 6/139 |
| 1 | `collect_to!` | yes 7/168 | yes 7/168 | yes 7/324 | yes 7/324 | yes 7/324 |
| 2 | `fill_with!` | length 113/2896 | yes 362/10332 | yes 133/4897 | yes 133/4897 | yes 133/4897 |
| 3 | `reverse!` | length 2048/60990 | blocks 2048/61074 | yes 1570/60044 | yes 1570/60044 | yes 1570/60044 |
| 4 | `_iterate_abstractarray` | length 76/1939 | yes 96/2581 | yes 92/3345 | yes 92/3345 | yes 92/3345 |
| 5 | `swap_first!` | length 74/1851 | yes 343/9542 | yes 335/12140 | yes 335/12140 | yes 335/12140 |
| 6 | `axes1` | yes 43/942 | yes 43/942 | yes 43/1223 | yes 43/1223 | yes 43/1223 |
| 7 | `power` | blocks 2048/35805 | blocks 2048/35805 | yes 283/10086 | yes 283/10086 | yes 283/10086 |
| 8 | `squares` | length 2048/67909 | length 2048/67909 | length 2048/100876 | forks 2048/97238 | forks 2048/97238 |
| 9 | `dec` | index 2048/49417 | index 2048/49417 | index 2048/95212 | stop 2048/97080 | stop 2048/97080 |
| 10 | `ndigits0zpb` | blocks 2048/44863 | blocks 2048/44863 | yes 1161/44956 | yes 1161/44956 | yes 1161/44956 |
| 11 | `__throw_gcd_overflow` | yes 46/1241 | yes 46/1241 | yes 46/1602 | yes 46/1602 | yes 46/1602 |
| 12 | `_throw_argerror` | yes 4/52 | yes 4/52 | yes 4/84 | yes 4/84 | yes 4/84 |
| 13 | `unchecked_oneto` | yes 13/301 | yes 13/301 | yes 13/393 | yes 13/393 | yes 13/393 |
| 14 | `StepRange` | yes 524/33095 | yes 524/33095 | yes 375/28809 | yes 375/28809 | yes 375/28809 |
| 15 | `Box` | yes 2/45 | yes 2/45 | yes 2/50 | yes 2/50 | yes 2/50 |
| 16 | `trunc` | yes 71/1023 | yes 71/1023 | yes 71/2015 | yes 71/2015 | yes 71/2015 |
| 17 | `_any_tuple` | yes 3/50 | yes 3/50 | yes 3/107 | yes 3/107 | yes 3/107 |
| 18 | `<` | yes 4/73 | yes 4/73 | yes 3/121 | yes 3/121 | yes 3/121 |
| 19 | `firstindex` | yes 56/1054 | yes 56/1054 | yes 56/1567 | yes 56/1567 | yes 56/1567 |
| 20 | `eachindex` | yes 47/1023 | yes 47/1023 | yes 47/1326 | yes 47/1326 | yes 47/1326 |
| 21 | `midpoint` | yes 16/346 | yes 16/346 | yes 16/440 | yes 16/440 | yes 16/440 |
| 22 | `acotd` | forks 27/521 | forks 27/521 | forks 27/795 | forks 27/795 | forks 2048/172590 |
| 23 | `UInt64` | yes 40/847 | yes 40/847 | yes 38/1311 | yes 38/1311 | yes 38/1311 |
| 24 | `top_set_bit` | yes 45/968 | yes 45/968 | yes 33/1032 | yes 33/1032 | yes 33/1032 |
| 25 | `length` | yes 5/87 | yes 5/87 | yes 5/112 | yes 5/112 | yes 5/112 |
| 26 | `+%` | yes 3/46 | yes 3/46 | yes 3/59 | yes 3/59 | yes 3/59 |
| 27 | `_string_n` | forks 81/3137 | forks 81/3137 | forks 79/3688 | yes 48/1611 | yes 48/1611 |
| 28 | `bswap` | yes 3/79 | yes 3/79 | yes 3/91 | yes 3/91 | yes 3/91 |
| 29 | `-` | yes 3/46 | yes 3/46 | yes 3/58 | yes 3/58 | yes 3/58 |
| 30 | `acot` | forks 24/465 | forks 24/465 | forks 24/711 | forks 24/711 | forks 2048/189875 |

| Pass | Controls | Old draw | Gained | Lost | Larger | Smaller | Total instructions |
| --- | --- | --- | --- | --- | --- | --- | --- |
| Header | 10 | 19 | – | – | 0 | 0 | 366615 |
| Store | 10 | 22 | 2, 4, 5 | – | 4 | 0 | 382468 |
| Widen | 10 | 25 | 3, 7, 10 | – | 32 | 8 | 389392 |
| Lists | 10 | 26 | 27 | – | 1 | 2 | 385545 |
| Numbers | 10 | 26 | – | – | 2 | 0 | 746504 |

Sizes include failed graphs. Larger and smaller count changes in instructions.

| Pass | Old rank | First stop |
| --- | --- | --- |
| Header | 2 | `attempt 15 at fill_with!@10 > setindex!@21 > _setindex!@9` |
| Header | 3 | `attempt 15 at reverse!@71 > getindex@10` |
| Header | 4 | `attempt 15 at _iterate_abstractarray@9 > getindex@10` |
| Header | 5 | `attempt 15 at swap_first!@1 > getindex@10` |
| Header | 7 | `block limit at power@24 > >>@6 > unsigned@3 > reinterpret@9 > isprimitivetype@5` |
| Header | 8 | `attempt 15 at squares@16 > push!@21 > _push!@6 > __safe_setindex!@6` |
| Header | 9 | `attempt 0 at dec@10 > ndigits@34 > diff_names@21 > iterate@12 > getindex@4` |
| Header | 10 | `block limit at ndigits0zpb@75 > bit_ndigits0z@7 > >>@12 > unsigned@3 > reinterpret@4 > isprimitivetype@17` |
| Header | 22 | `fork limit at acotd@3 > acot@3 > inv@5 > float@2 > AbstractFloat@2 > Float64@2` |
| Header | 27 | `fork limit at _string_n@4` |
| Header | 30 | `fork limit at acot@3 > inv@5 > float@2 > AbstractFloat@2 > Float64@2` |
| Store | 3 | `block limit at reverse!@61 > Colon@4 > UnitRange@11 > unitrange_last@14 > _range_wrapping_sub@2` |
| Store | 7 | `block limit at power@24 > >>@6 > unsigned@3 > reinterpret@9 > isprimitivetype@5` |
| Store | 8 | `attempt 15 at squares@16 > push!@21 > _push!@6 > __safe_setindex!@6` |
| Store | 9 | `attempt 0 at dec@10 > ndigits@34 > diff_names@21 > iterate@12 > getindex@4` |
| Store | 10 | `block limit at ndigits0zpb@75 > bit_ndigits0z@7 > >>@12 > unsigned@3 > reinterpret@4 > isprimitivetype@17` |
| Store | 22 | `fork limit at acotd@3 > acot@3 > inv@5 > float@2 > AbstractFloat@2 > Float64@2` |
| Store | 27 | `fork limit at _string_n@4` |
| Store | 30 | `fork limit at acot@3 > inv@5 > float@2 > AbstractFloat@2 > Float64@2` |
| Widen | 8 | `attempt 15 at squares@16 > push!@21 > _push!@6 > __safe_setindex!@6` |
| Widen | 9 | `attempt 0 at dec@10 > ndigits@34 > diff_names@6 > iterate@4 > iterate@12 > getindex@4` |
| Widen | 22 | `fork limit at acotd@3 > acot@3 > inv@5 > float@2 > AbstractFloat@2 > Float64@2` |
| Widen | 27 | `fork limit at _string_n@4` |
| Widen | 30 | `fork limit at acot@3 > inv@5 > float@2 > AbstractFloat@2 > Float64@2` |
| Lists | 8 | `fork limit at squares@16 > push!@21 > _push!@2 > _growend!@36 > _growend_internal!@113 > !==@7` |
| Lists | 9 | `definition stop a name that this image doesn't have: memoryrefget at dec@10 > ndigits@34 > diff_names@27 > splat@112 > getproperty@3` |
| Lists | 22 | `fork limit at acotd@3 > acot@3 > inv@5 > float@2 > AbstractFloat@2 > Float64@2` |
| Lists | 30 | `fork limit at acot@3 > inv@5 > float@2 > AbstractFloat@2 > Float64@2` |
| Numbers | 8 | `fork limit at squares@16 > push!@21 > _push!@2 > _growend!@36 > _growend_internal!@113 > !==@7` |
| Numbers | 9 | `definition stop a name that this image doesn't have: memoryrefget at dec@10 > ndigits@34 > diff_names@27 > splat@112 > getproperty@3` |
| Numbers | 22 | `fork limit at acotd@3 > acot@3 > inv@8 > /@2` |
| Numbers | 30 | `fork limit at acot@3 > inv@8 > /@2` |

## Thirty new methods

25 melted. 20 melted and returned on at least four of eight inputs.

| Rank | Method | Melted | Both | Returns | Throws | Unfinished | Blocks/instructions | First stop |
| --- | --- | --- | --- | --- | --- | --- | --- | --- |
| 1 | `_growend_internal!` | no | no | 7 | 1 | 0 | 2048/99231 | `opaque branch at _growend_internal!@79` |
| 2 | `setindex!` | yes | yes | 6 | 2 | 0 | 92/3367 | – |
| 3 | `filter` | no | no | 1 | 7 | 0 | 66/2100 | `attempt 0 at filter@10 > iterate@3 > iterate_starting_state@4 > iterate_starting_state@2 > firstindex@6 > eachindex@3 > length@3` |
| 4 | `put_second!` | yes | yes | 7 | 1 | 0 | 168/6058 | – |
| 5 | `pop!` | yes | yes | 7 | 1 | 0 | 1280/44580 | – |
| 6 | `at_index` | yes | yes | 6 | 2 | 0 | 74/2668 | – |
| 7 | `afoldl` | yes | yes | 8 | 0 | 0 | 20/1808 | – |
| 8 | `_evalpoly` | yes | no | 0 | 8 | 0 | 22/681 | – |
| 9 | `sref` | yes | yes | 8 | 0 | 0 | 124/4104 | – |
| 10 | `_fill!` | yes | yes | 8 | 0 | 0 | 516/17043 | – |
| 11 | `require_one_based_indexing` | yes | no | 0 | 8 | 0 | 15/400 | – |
| 12 | `_throw_boundserror_indices` | yes | no | 0 | 8 | 0 | 27/897 | – |
| 13 | `Sum` | yes | yes | 8 | 0 | 0 | 2/50 | – |
| 14 | `RefValue` | yes | yes | 8 | 0 | 0 | 9/263 | – |
| 15 | `BoundsError` | yes | yes | 8 | 0 | 0 | 19/659 | – |
| 16 | `oneunit` | yes | no | 0 | 8 | 0 | 3/56 | – |
| 17 | `\|` | yes | yes | 8 | 0 | 0 | 3/59 | – |
| 18 | `rem` | yes | yes | 8 | 0 | 0 | 130/4240 | – |
| 19 | `ndims` | yes | yes | 8 | 0 | 0 | 4/80 | – |
| 20 | `fld` | no | no | 8 | 0 | 0 | 587/26976 | `fork limit at fld@3 > div@41 > _sdiv_nocheck@17` |
| 21 | `xor` | yes | yes | 8 | 0 | 0 | 3/58 | – |
| 22 | `isempty` | yes | yes | 8 | 0 | 0 | 13/380 | – |
| 23 | `_memory_offset` | no | no | 0 | 0 | 8 | 7/165 | `definition stop a method whose code this image doesn't have: _to_linear_index at _memory_offset@5` |
| 24 | `elsize` | yes | no | 0 | 8 | 0 | 4/82 | – |
| 25 | `is_top_bit_set` | yes | yes | 8 | 0 | 0 | 6/231 | – |
| 26 | `-` | yes | yes | 8 | 0 | 0 | 3/60 | – |
| 27 | `size` | yes | yes | 8 | 0 | 0 | 3/53 | – |
| 28 | `toInt64` | yes | yes | 8 | 0 | 0 | 33/1174 | – |
| 29 | `&` | yes | yes | 8 | 0 | 0 | 3/58 | – |
| 30 | `resize!` | no | no | 7 | 0 | 1 | 2048/92535 | `opaque branch at resize!@2 > #resize!#90@30 > _growend!@36 > _growend_internal!@79` |
