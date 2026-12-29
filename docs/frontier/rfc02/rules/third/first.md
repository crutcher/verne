# first

Completed out of 30, in column order — 4, 28, 30, 8, 8.

| File | Text | Replay | rc2 | Verne recursion | Verne machine |
|---|---|---|---|---|---|
| integer_to_float_1 | stop definition | `-2\n2\n2\n-2` | `-2\n2\n2\n-2` | `-2\n2\n2\n-2` | `-2\n2\n2\n-2` |
| keep_iterable_1 | (floats) `true\n2\n3.5` | `true\n2\n3.5` | `true\n2\n3.5` | `true\n2\n3.5` | `true\n2\n3.5` |
| keyword_type_errors_1 | stop form | `true\nfalse\nfalse\ntrue` | `true\nfalse\nfalse\ntrue` | stop R1563 | stop R1563 |
| local_type_each_time_1 | `false` | `false` | `false` | stop unsupported | stop unsupported |
| skip_keeps_indices_1 | stop form | `1\n2\n3` | `1\n2\n3` | stop unsupported | stop unsupported |
| comprehension_of_vectors_1 | stop form | `2` | `2` | stop unsupported | stop unsupported |
| mixed_arguments_1 | stop form | `1\n2.5\n3\n3` | `1\n2.5\n3\n3` | stop unsupported | stop unsupported |
| unselected_branch_1 | stop checker_limit | `2.5\n2.5` | `2.5\n2.5` | `2.5\n2.5` | `2.5\n2.5` |
| promotion_to_any_1 | stop missing_row | `true\ntrue` | `true\ntrue` | stop R2500 | stop R2500 |
| unsafe_trunc_nan_1 | stop missing_row | `true` | `true` | stop R2500 | stop R2500 |
| space_after_sign_1 | stop missing_row | `-32768` | `-32768` | `-32768` | `-32768` |
| string_macro_suffix_1 | stop form | stop lowering | `true` | stop unsupported | stop unsupported |
| sum_missing_1 | stop missing_row | `true` | `true` | stop R1017 | stop R1017 |
| lower_bound_unbound_1 | stop form | `2` | `2` | stop R1506 | stop R1506 |
| **type_in_value_tuple_1** | `true` | stop image lacks Type | `2` | stop R3050 | stop R3050 |
| return_skips_else_1 | stop form | `false` | `false` | `false` | `false` |
| mask_shape_1 | stop form | `0\n2` | `0\n2` | stop unsupported | stop unsupported |
| two_writes_one_index_1 | stop definition | `true` | `true` | stop R1017 | stop R1017 |
| empty_enumerate_1 | (scalars) `0\n4` | `0\n4` | `0\n4` | stop R2500 | stop R2500 |
| stack_columns_1 | stop definition | `3\ntrue` | `3\ntrue` | stop R1017 | stop R1017 |
| zip_leaves_next_1 | stop missing_row | `3.5` | `3.5` | stop R4119 | stop R4119 |
| divide_after_widening_1 | stop definition | `32768` | `32768` | `32768` | `32768` |
| one_abstract_type_1 | stop missing_row | `-4` | `-4` | stop R2500 | stop R2500 |
| tuple_and_vector_1 | stop missing_row | `true\nfalse` | `true\nfalse` | `true\nfalse` | `true\nfalse` |
| descending_slice_1 | stop definition | `4:2:8` | `4:2:8` | stop unsupported | stop unsupported |
| nextind_past_end_1 | stop definition | `9223372036854775807` | `9223372036854775807` | stop unsupported | stop unsupported |
| bigint_tuple_identity_1 | stop missing_row | `true` | `true` | `true` | `true` |
| semicolon_shadow_1 | stop form | `false` | `false` | stop unsupported | stop unsupported |
| cycle_once_1 | stop missing_row | `2` | `2` | stop R4119 | stop R4119 |
| write_after_growth_1 | stop form | `true` | `true` | stop unsupported | stop unsupported |
