# original

Completed out of 30, in column order — 10, 28, 30, 9, 9.

| File | Text | Replay | rc2 | Verne recursion | Verne machine |
|---|---|---|---|---|---|
| integer_to_float | (scalars) `4` | `4` | `4` | `4` | `4` |
| keep_iterable | `1\n2` | `1\n2` | `1\n2` | `1\n2` | `1\n2` |
| keyword_type_errors | stop form | `MethodError\nTypeError` | `MethodError\nTypeError` | stop unsupported | stop unsupported |
| local_type_each_time | stop translation | `2.0` | `2.0` | `2.0` | `2.0` |
| skip_keeps_indices | stop form | `(CartesianIndex(1, 2), 2)` | `(CartesianIndex(1, 2), 2)` | stop R2500 | stop R2500 |
| comprehension_of_vectors | stop form | `[[1], [2]]` | `[[1], [2]]` | stop unsupported | stop unsupported |
| mixed_arguments | stop form | `1234` | `1234` | stop unsupported | stop unsupported |
| unselected_branch | `1` | `1` | `1` | `1` | `1` |
| promotion_to_any | stop missing_row | `Any` | `Any` | stop R2500 | stop R2500 |
| **unsafe_trunc_nan** | (scalars) `0` | `0` | `-9223372036854775808` | stop R2500 | stop R2500 |
| space_after_sign | stop missing_row | `-128` | `-128` | `-128` | `-128` |
| string_macro_suffix | stop form | stop lowering | `(String, Int64)` | stop unsupported | stop unsupported |
| sum_missing | stop missing_row | `(missing, 1)` | `(missing, 1)` | stop R1017 | stop R1017 |
| lower_bound_unbound | stop form | `(true, false)` | `(true, false)` | stop unsupported | stop unsupported |
| type_in_value_tuple | stop definition | stop old method not ruled out for 358 962 | `(true, TypeError)` | stop R3050 | stop R3050 |
| return_skips_else | stop form | `1` | `1` | `1` | `1` |
| mask_shape | stop form | `(1, 2)` | `(1, 2)` | stop R2500 | stop R2500 |
| two_writes_one_index | (scalars) `[3]` | `[3]` | `[3]` | stop R1017 | stop R1017 |
| empty_enumerate | stop missing_row | `(0, 0)` | `(0, 0)` | stop R2500 | stop R2500 |
| stack_columns | stop missing_row | `[1 3; 2 4]` | `[1 3; 2 4]` | stop R2500 | stop R2500 |
| zip_leaves_next | stop missing_row | `1` | `1` | stop R4119 | stop R4119 |
| divide_after_widening | (scalars) `128` | `128` | `128` | `128` | `128` |
| one_abstract_type | (showtypes) `Int64` | `Int64` | `Int64` | stop R2500 | stop R2500 |
| tuple_and_vector | (showtypes) `(true, false)` | `(true, false)` | `(true, false)` | `(true, false)` | `(true, false)` |
| descending_slice | (scalars) `12:-1:10` | `12:-1:10` | `12:-1:10` | stop unsupported | stop unsupported |
| nextind_past_end | (scalars) `5` | `5` | `5` | stop unsupported | stop unsupported |
| **bigint_tuple_identity** | stop missing_row | `(true, false)` | `(true, false)` | `(true, true)` | `(true, true)` |
| semicolon_shadow | stop form | `[1, 2]` | `[1, 2]` | stop unsupported | stop unsupported |
| cycle_once | stop missing_row | `[1, 2]` | `[1, 2]` | stop R4119 | stop R4119 |
| write_after_growth | stop form | `5` | `5` | stop unsupported | stop unsupported |
