# book

Completed out of 30, in column order — 30, 29, 30, 15, 15.

| File | Text | Replay | rc2 | Verne recursion | Verne machine |
|---|---|---|---|---|---|
| default_skips_method | `1` | `1` | `1` | `1` | `1` |
| default_unpacked_name | `(1, 7)` | `(1, 7)` | `(1, 7)` | `(1, 7)` | `(1, 7)` |
| tuple_of_a_type | (compact) `(\"applies\", false)` | `(\"applies\", false)` | `(\"applies\", false)` | `(\"applies\", false)` | `(\"applies\", false)` |
| splat_constant_array | `(2, 3)` | `(2, 3)` | `(2, 3)` | stop R1017 | stop R1017 |
| literal_power | (pairseed) `(\"ordinary\", \"literal\")` | `(\"ordinary\", \"literal\")` | `(\"ordinary\", \"literal\")` | stop unsupported | stop unsupported |
| chain_order | `1 2 true` | `1 2 true` | `1 2 true` | `1 2 true` | `1 2 true` |
| property_before_keyword | `1010` | `1010` | `1010` | `1010` | `1010` |
| update_index_once | `[1, 0]` | `[1, 0]` | `[1, 0]` | stop R1017 | stop R1017 |
| right_side_first | `(1, 0)` | `(1, 0)` | `(1, 0)` | `(1, 0)` | `(1, 0)` |
| store_order | `value array index [5]` | `value array index [5]` | `value array index [5]` | stop R1017 | stop R1017 |
| **unpacking_value** | `(1, 2)` | `1` | `1` | `(1, 2)` | `(1, 2)` |
| swap_elements | `[2, 1]` | `[2, 1]` | `[2, 1]` | stop R1017 | stop R1017 |
| field_assignment_value | `(1.0, 1)` | `(1.0, 1)` | `(1.0, 1)` | `(1.0, 1)` | `(1.0, 1)` |
| typed_variable_convert | (fresh) `D()` | `D()` | `D()` | stop unsupported | stop unsupported |
| repeated_index_update | (narrow) `([2], [3])` | `([2], [3])` | `([2], [3])` | stop R1017 | stop R1017 |
| function_in_skipped_loop | `false` | `false` | `false` | `false` | `false` |
| outer_keeps_assignment | `(1, 1)\n(3, 2)` | `(1, 1)\n(3, 2)` | `(1, 1)\n(3, 2)` | `(1, 1)\n(3, 2)` | `(1, 1)\n(3, 2)` |
| **closures_share_outer** | `2` | `1` | `1` | stop R1018 | stop R1018 |
| return_in_finally | `2` | `2` | `2` | `2` | `2` |
| **catch_negative_length** | `caught` | `caught` | `no error` | stop R2500 | stop R2500 |
| div_and_slash | (trailing) `(59.0, 60.0)` | `(59.0, 60.0)` | `(59.0, 60.0)` | `(59.0, 60.0)` | `(59.0, 60.0)` |
| length_wraps | `0` | `0` | `0` | `0` | `0` |
| sum_grouping | (compact) `3.1000000000000014` | `3.1000000000000014` | `3.1000000000000014` | stop R2500 | stop R2500 |
| **fraction_to_float** | (rounded) `1.0` | `1.0000000000000002` | `1.0000000000000002` | stop R2500 | stop R2500 |
| false_times_infinity | (compact) `(0.0, -0.0, NaN)` | `(0.0, -0.0, NaN)` | `(0.0, -0.0, NaN)` | `(0.0, -0.0, NaN)` | `(0.0, -0.0, NaN)` |
| **tuple_of_unions** | `(false, true, false)` | `(false, true, false)` | `(true, true, false)` | `(false, true, false)` | `(false, true, false)` |
| **empty_broadcast_type** | (estimates) `Core.TypeEgal{Int64}` | `Core.TypeEgal{Int64}` | `DataType` | stop R2500 | stop R2500 |
| parameter_without_value | `(false, true)` | `(false, true)` | `(false, true)` | stop R2500 | stop R2500 |
| datatype_method | (phrases) `(\"DataType\", \"integer type\")` | `(\"DataType\", \"integer type\")` | `(\"DataType\", \"integer type\")` | stop R1580 | stop R1580 |
| **alias_zero_length** | (previous) `Tuple{Tuple{}, String}` | `Tuple{Tuple{}, ` stop old method not ruled out for 421 547 86 | `Tuple{Tuple{}, Int64}` | stop unsupported | stop unsupported |
