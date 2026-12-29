# The thirty rules from source

Read a cell as stdout with one final LF suppressed. ∅ means successful completion with no output. A throw records stdout and the exception type before the host prints its diagnostic. A stop claims no answer. A checker limit leaves the result open. The mark ! means outside the rulebook. A syntax diagnostic only identifies the host message. See [the protocol](README.md).

## rules

Of 30, 21 finish from text, 29 on rc2 code, 15 by recursion and 15 by machine. All four finish on 12.

| Rule | Book | Text | On rc2 code | Recursion | Machine | rc2 |
| --- | --- | --- | --- | --- | --- | --- |
| default_skips_method | `1`  | `1` | `1` | `1` | `1` | `1` |
| default_unpacked_name | `(1, 7)`  | `(1, 7)` | `(1, 7)` | `(1, 7)` | `(1, 7)` | `(1, 7)` |
| tuple_of_a_type | `(\"applies\", false)`  | stop checker_limit | `(\"applies\", false)` | `(\"applies\", false)` | `(\"applies\", false)` | `(\"applies\", false)` |
| splat_constant_array | `(2, 3)`  | `(2, 3)` | `(2, 3)` | stop R1017 | stop R1017 | `(2, 3)` |
| literal_power | `(\"ordinary\", \"literal\")`  | stop form | `(\"ordinary\", \"literal\")` | stop unsupported | stop unsupported | `(\"ordinary\", \"literal\")` |
| chain_order | free | `1 2 true` | `1 2 true` | `1 2 true` | `1 2 true` | `1 2 true` |
| property_before_keyword | `1010`  | `1010` | `1010` | `1010` | `1010` | `1010` |
| update_index_once | `[1, 0]`  | `[1, 0]` | `[1, 0]` | stop R1017 | stop R1017 | `[1, 0]` |
| right_side_first | `(1, 0)`  | `(1, 0)` | `(1, 0)` | `(1, 0)` | `(1, 0)` | `(1, 0)` |
| store_order | `value array index [5]`  | `value array index [5]` | `value array index [5]` | stop R1017 | stop R1017 | `value array index [5]` |
| unpacking_value | `(1, 2)`  | `(1, 2)` | ! `1` | `(1, 2)` | `(1, 2)` | ! `1` |
| swap_elements | `[2, 1]`  | `[2, 1]` | `[2, 1]` | stop R1017 | stop R1017 | `[2, 1]` |
| field_assignment_value | `(1.0, 1)`  | `(1.0, 1)` | `(1.0, 1)` | `(1.0, 1)` | `(1.0, 1)` | `(1.0, 1)` |
| typed_variable_convert | `D()`  | stop form | `D()` | stop unsupported | stop unsupported | `D()` |
| repeated_index_update | `([2], [3])`  | stop missing_row | `([2], [3])` | stop R1017 | stop R1017 | `([2], [3])` |
| function_in_skipped_loop | `false`  | `false` | `false` | `false` | `false` | `false` |
| outer_keeps_assignment | `(1, 1)\n(3, 2)`  | `(1, 1)\n(3, 2)` | `(1, 1)\n(3, 2)` | `(1, 1)\n(3, 2)` | `(1, 1)\n(3, 2)` | `(1, 1)\n(3, 2)` |
| closures_share_outer | `2`  | `2` | ! `1` | stop R1018 | stop R1018 | ! `1` |
| return_in_finally | `2`  | `2` | `2` | `2` | `2` | `2` |
| catch_negative_length | `caught`  | `caught` | `caught` | stop R2500 | stop R2500 | ! `no error` |
| div_and_slash | `(59.0, 60.0)`  | stop checker_limit | `(59.0, 60.0)` | `(59.0, 60.0)` | `(59.0, 60.0)` | `(59.0, 60.0)` |
| length_wraps | `0`  | `0` | `0` | `0` | `0` | `0` |
| sum_grouping | free | stop checker_limit | `3.1000000000000014` | stop R2500 | stop R2500 | `3.1000000000000014` |
| fraction_to_float | `1.0`  | `1.0` | ! `1.0000000000000002` | stop R2500 | stop R2500 | ! `1.0000000000000002` |
| false_times_infinity | `(0.0, -0.0, NaN)`  | stop checker_limit | `(0.0, -0.0, NaN)` | `(0.0, -0.0, NaN)` | `(0.0, -0.0, NaN)` | `(0.0, -0.0, NaN)` |
| tuple_of_unions | `(false, true, false)`  | `(false, true, false)` | `(false, true, false)` | `(false, true, false)` | `(false, true, false)` | ! `(true, true, false)` |
| empty_broadcast_type | free | stop definition | `Core.TypeEgal{Int64}` | stop R2500 | stop R2500 | `DataType` |
| parameter_without_value | `(false, true)`  | `(false, true)` | `(false, true)` | stop R2500 | stop R2500 | `(false, true)` |
| datatype_method | `(\"DataType\", \"integer type\")`  | stop checker_limit | `(\"DataType\", \"integer type\")` | stop R1580 | stop R1580 | `(\"DataType\", \"integer type\")` |
| alias_zero_length | `Tuple{Tuple{}, String}`  | `Tuple{Tuple{}, String}` | `Tuple{Tuple{}, ` stop old method not ruled out for 421 547 86 | stop unsupported | stop unsupported | ! `Tuple{Tuple{}, Int64}` |
