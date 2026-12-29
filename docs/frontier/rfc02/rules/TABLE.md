# Julia rules

Each backtick literal in an engine column is normal stdout with one final LF omitted. Internal LF appears as `\n`. Program stderr is empty on returns. A stop shows the first barrier and any stdout. Verne also writes its unsupported diagnostic to stderr at the given file line. Lower means the lowerer emitted unreachable in the named statement or its body. Front-end rejections carry no streams. A question mark means no classification.

**!** falls outside the book. **in** belongs to a free set. Open uses rc2. The rc1 column shows only changes. The book column gives the target, including corrections.

| Rule | Book | rc2 | rc1 change | Verne recursion | Verne machine | Definition on rc2 IR | Definition on text |
|---|---|---|---|---|---|---|---|
| unpacking_value | a bug `(1, 2)` | ! `1` |  | `(1, 2)` | `(1, 2)` | ! `1` | `(1, 2)` |
| closures_share_outer | a bug `2` | ! `1` |  | stop R1018 L13 build Any[] | stop R1018 L13 build Any[] | ! `1` | stop lower method with closures |
| catch_negative_length | a bug `caught` | ! `no error` |  | stop R2500 L12 resolve NTuple | stop R2500 L12 resolve NTuple | `caught` | stop lower method with catch |
| fraction_to_float | a bug `1.0` | ! `1.0000000000000002` |  | stop R2500 L5 resolve // | stop R2500 L5 resolve // | ! `1.0000000000000002` | stop image lacks // |
| tuple_of_unions | a bug `(false, true, false)` | ! `(true, true, false)` |  | `(false, true, false)` | `(false, true, false)` | `(false, true, false)` | stop cannot exclude an omitted method |
| alias_zero_length | a bug `Tuple{Tuple{}, String}` | ! `Tuple{Tuple{}, Int64}` |  | stop L4 define F{N,T,U} | stop L4 define F{N,T,U} | stop image lacks Tuple, stdout "Tuple{" | stop lower parametric alias |
| splat_constant_array | a bug `(2, 3)` | `(2, 3)` | ! `(2, 2)` | stop R1017 L4 build a vector | stop R1017 L4 build a vector | `(2, 3)` | stop lower const vector |
| default_skips_method | open `1` | `1` |  | `1` | `1` | `1` | stop translate default methods |
| default_unpacked_name | open `(1, 7)` | `(1, 7)` |  | `(1, 7)` | `(1, 7)` | `(1, 7)` | stop lower unpacked default method |
| tuple_of_a_type | promised `("applies", false)` | `("applies", false)` |  | `("applies", false)` | `("applies", false)` | `("applies", false)` | stop translate Type{Int} signature |
| literal_power | promised `("ordinary", "literal")` | `("ordinary", "literal")` |  | stop L5 define Base.:^(::P, n::Int) | stop L5 define Base.:^(::P, n::Int) | `("ordinary", "literal")` | stop translate struct P |
| chain_order | free | in `1 2 true` |  | in `1 2 true` | in `1 2 true` | in `1 2 true` | in `1 2 true` |
| property_before_keyword | open `1010` | `1010` |  | `1010` | `1010` | `1010` | stop lower named tuple |
| update_index_once | promised `[1, 0]` | `[1, 0]` |  | stop R1017 L5 build a vector | stop R1017 L5 build a vector | `[1, 0]` | stop lower named tuple |
| right_side_first | promised `(1, 0)` | `(1, 0)` |  | `(1, 0)` | `(1, 0)` | `(1, 0)` | `(1, 0)` |
| store_order | promised `value array index [5]` | `value array index [5]` |  | stop R1017 L5 build a vector | stop R1017 L5 build a vector | `value array index [5]` | stop lower vector |
| swap_elements | promised `[2, 1]` | `[2, 1]` |  | stop R1017 L4 build a vector | stop R1017 L4 build a vector | `[2, 1]` | stop lower vector |
| field_assignment_value | promised `(1.0, 1)` | `(1.0, 1)` |  | `(1.0, 1)` | `(1.0, 1)` | `(1.0, 1)` | stop translate mutable struct Box |
| typed_variable_convert | open `D()` | `D()` |  | stop L5 define Base.convert(::Type{D}, d::D) | stop L5 define Base.convert(::Type{D}, d::D) | `D()` | stop translate struct D |
| repeated_index_update | open `([2], [3])` | `([2], [3])` |  | stop R1017 L4 build a vector | stop R1017 L4 build a vector | `([2], [3])` | stop lower vector |
| function_in_skipped_loop | promised `false` | `false` |  | `false` | `false` | `false` | stop lower while with method |
| outer_keeps_assignment | open `(1, 1)\n(3, 2)` | `(1, 1)\n(3, 2)` |  | `(1, 1)\n(3, 2)` | `(1, 1)\n(3, 2)` | `(1, 1)\n(3, 2)` | `(1, 1)\n(3, 2)` |
| return_in_finally | promised `2` | `2` |  | `2` | `2` | `2` | stop lower method with finally |
| div_and_slash | promised `(59.0, 60.0)` | `(59.0, 60.0)` |  | `(59.0, 60.0)` | `(59.0, 60.0)` | `(59.0, 60.0)` | stop cannot exclude an omitted method |
| length_wraps | promised `0` | `0` |  | `0` | `0` | `0` | `0` |
| sum_grouping | free | in `3.1000000000000014` |  | stop R2500 L4 resolve sum | stop R2500 L4 resolve sum | in `3.1000000000000014` | stop image lacks sum |
| false_times_infinity | promised `(0.0, -0.0, NaN)` | `(0.0, -0.0, NaN)` |  | `(0.0, -0.0, NaN)` | `(0.0, -0.0, NaN)` | `(0.0, -0.0, NaN)` | stop cannot exclude an omitted method |
| empty_broadcast_type | free | in `DataType` |  | stop R2500 L4 resolve eltype | stop R2500 L4 resolve eltype | in `Core.TypeEgal{Int64}` | stop lower broadcast expression |
| parameter_without_value | promised `(false, true)` | `(false, true)` |  | stop R2500 L4 resolve Vararg | stop R2500 L4 resolve Vararg | `(false, true)` | stop lower Vararg method |
| datatype_method | promised `("DataType", "integer type")` | `("DataType", "integer type")` |  | stop R1580 L7 dispatch f(Float64) | stop R1580 L7 dispatch f(Float64) | `("DataType", "integer type")` | stop lower first Type{T} method |

## Free sets

- The two traces are `1 2 true` and `2 1 true`.
- Every binary grouping of 31 copies of Float64(0.1) gives one of `3.099999999999999`, `3.0999999999999996`, `3.1`, `3.1000000000000005`, `3.100000000000001`, `3.1000000000000014`, `3.100000000000002`.
- An empty broadcast may infer a type R covering the value Int64 (`Int64 isa R`). The checker recognizes DataType, Type{Int64}, Core.TypeEgal{Int64}, Type and Any. Other spellings need review.

## Counts

Normal returns / stops / unknowns, then returns outside the book.

- rc2 30 / 0 / 0, 6 outside
- rc1 30 / 0 / 0, 7 outside
- recursion 15 / 15 / 0, 0 outside
- machine 15 / 15 / 0, 0 outside
- image 29 / 1 / 0, 3 outside
- text 5 / 25 / 0, 0 outside
