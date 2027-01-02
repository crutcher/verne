<!-- Written by tools/typescript/src/families.ts; don't edit. -->
# What is proved about Base's methods

Each row is a law: what the method returns for **every** argument of these types. An integer type is any of Julia's ten, `Int8` to `UInt128`.
`x`, `y` and `z` are the arguments in order, and the arithmetic in the column "Result" is that of whole numbers, without overflow; "wrapped" says that the result is then taken modulo 2^width, into the type's range.

- **It holds if** names the functions that the method calls. The theorem `NAME-body` holds in every process in which they still mean what they mean in Base. The theorem `NAME` has no condition left: it is about one process, written out in `Warm`: Base's names as the prelude leaves them, and the types of the calls' arguments in the type store. That a running program gets to this process is not proved.
- **Within N turns**: so many steps of the evaluator are enough, and no more than a few nested calls.
- Every row is also asked of Julia 1.14.0-rc2, on edge values of every type: `bun tools/typescript/src/families.ts julia > check.jl`, then `julia-1.14 check.jl`.

The 182 laws are in `lemmas/Family*.antt`, under the names that the lists after each table give.

## `FamilyOrders`

| Method | Arguments | It holds if | Result | What remains |
|---|---|---|---|---|
| `signbit` | an integer of any type | `<` is Base's | x < 0, within 7 turns | nothing |
| `flipsign` | two integers of one type | `+`, `-`, `flipsign_int`, `ifelse`, `signbit` are Base's | −x if y < 0, else x, wrapped, within 34 turns | nothing |
| `abs` | an integer of any type | `flipsign` is Base's | \|x\|, wrapped, within 16 turns | nothing |
| `getproperty` | the module `Core`, `:ifelse` | `getglobal` is Base's | Core's own `ifelse`, within 8 turns | nothing |
| `ifelse` | a `Bool`, an integer of any type, an integer of any type | `Core`, `getproperty` are Base's | y if x, else z, within 19 turns | nothing |
| `ifelse` | three `Bool`s | `Core`, `getproperty` are Base's | y if x, else z, within 19 turns | nothing |
| `ifelse` | a `Bool`, a `Char`, a `Char` | `Core`, `getproperty` are Base's | y if x, else z, within 19 turns | nothing |
| `isunordered`, `isnan`, `isempty` | an integer of any type |  | false, within 4 turns | nothing |
| `>` | two integers of one type | `<` is Base's | y < x, within 8 turns | nothing |
| `>=` | two integers of one type | `<=` is Base's | y ≤ x, within 8 turns | nothing |
| `!=` | two integers of one type | `!`, `==` are Base's | x ≠ y, within 10 turns | nothing |
| `isless` | two integers of one type | `<` is Base's | x < y, within 8 turns | nothing |
| `isequal` | two integers of one type | `==`, `Bool` are Base's | x = y, within 10 turns | nothing |
| `in`, `∈` | two integers of one type | `==` is Base's | x = y, within 8 turns | nothing |
| `∋` | two integers of one type | `in` is Base's | y = x, within 16 turns | nothing |
| `∌` | two integers of one type | `!`, `∋` are Base's | y ≠ x, within 26 turns | nothing |
| `∉` | two integers of one type | `!`, `∈` are Base's | x ≠ y, within 18 turns | nothing |
| `isgreater` | two integers of one type | `isless`, `isunordered` are Base's | y < x, within 28 turns | nothing |
| `+%` | two integers of one type | `add_int` is Base's | x + y, wrapped, within 8 turns | nothing |
| `-%` | two integers of one type | `sub_int` is Base's | x − y, wrapped, within 8 turns | nothing |
| `*%` | two integers of one type | `mul_int` is Base's | x · y, wrapped, within 8 turns | nothing |
| `!=` | two `Bool`s | `!`, `==` are Base's | x ≠ y, within 10 turns | nothing |
| `-%` | an integer of any type | `neg_int` is Base's | −x, wrapped, within 7 turns | nothing |
| `copysign` | two unsigned integers of one type | `!=`, `+`, `-`, `ifelse`, `signbit` are Base's | x, within 39 turns | nothing |
| `signequal` | two integers of one type | `==`, `Bool`, `signbit` are Base's | (x < 0) = (y < 0), within 23 turns | nothing |
| `cmp` | two integers of one type | `ifelse`, `isless` are Base's | −1 if x < y, else 1 if y < x, else 0, as an Int, within 35 turns | nothing |
| `promote_type` | an integer type `T`, twice |  | T, within 5 turns | nothing |
| `min` | two integers of one type | `<`, `ifelse` are Base's | y if y < x, else x, within 31 turns | nothing |
| `max` | two integers of one type | `%`, `<`, `ifelse`, `promote_type` are Base's | y if x < y, else x, within 43 turns | nothing |
| `minmax` | two integers of one type | `max`, `min` are Base's | (y if y < x, else x; y if x < y, else x), within 56 turns | nothing |
| `isnegative` | an integer of any signed type | `<` is Base's | x < 0, within 7 turns | nothing |
| `>` | an integer of any type, an `Int64` | `<` is Base's | y < x, within 8 turns | nothing |
| `>=` | an integer of any type, an `Int64` | `<=` is Base's | y ≤ x, within 8 turns | nothing |
| `!=` | an integer of any type, an `Int64` | `!`, `==` are Base's | x ≠ y, within 10 turns | nothing |
| `isless` | an integer of any type, an `Int64` | `<` is Base's | x < y, within 8 turns | nothing |
| `isequal` | an integer of any type, an `Int64` | `==`, `Bool` are Base's | x = y, within 10 turns | nothing |
| `in`, `∈` | an integer of any type, an `Int64` | `==` is Base's | x = y, within 8 turns | nothing |
| `>` | an `Int64`, an integer of any type | `<` is Base's | y < x, within 8 turns | nothing |
| `>=` | an `Int64`, an integer of any type | `<=` is Base's | y ≤ x, within 8 turns | nothing |
| `!=` | an `Int64`, an integer of any type | `!`, `==` are Base's | x ≠ y, within 10 turns | nothing |
| `isless` | an `Int64`, an integer of any type | `<` is Base's | x < y, within 8 turns | nothing |
| `isequal` | an `Int64`, an integer of any type | `==`, `Bool` are Base's | x = y, within 10 turns | nothing |
| `in`, `∈` | an `Int64`, an integer of any type | `==` is Base's | x = y, within 8 turns | nothing |
| `ispositive` | an integer of any type | `>` is Base's | 0 < x, within 15 turns | nothing |
| `conj`, `transpose`, `real`, `identity`, `copy` | an integer of any type |  | x, within 5 turns | nothing |
| `adjoint` | an integer of any type | `conj` is Base's | x, within 12 turns | nothing |
| `abs2` | an integer of any type | `*` is Base's | x · x, wrapped, within 8 turns | nothing |
| `isinteger`, `isfinite`, `isreal` | an integer of any type |  | true, within 4 turns | nothing |
| `isinf` | an integer of any type | `!`, `&`, `isfinite`, `isnan` are Base's | false, within 20 turns | nothing |
| `size`, `axes` | an integer of any type |  | (), within 5 turns | nothing |
| `ndims` | an integer of any type |  | 0, as an Int, within 4 turns | nothing |
| `muladd`, `fma` | three integers of one type | `*`, `+` are Base's | (x · y) + z, wrapped, within 11 turns | nothing |
| `negate` | an integer of any signed type | `-` is Base's | −x, wrapped, within 7 turns | nothing |

Theorems: `signbit`, `flipsign`, `abs`, `core_choice`, `ifelse`, `ifelse_bool`, `ifelse_chr`, `isunordered`, `isnan`, `isempty`, `greater`, `at_least`, `unequal`, `isless`, `isequal`, `within`, `among`, `holding`, `lacking`, `outside`, `isgreater`, `plus_wrapped`, `minus_wrapped`, `times_wrapped`, `unequal_bool`, `turned`, `copysign_unsigned`, `signequal`, `cmp`, `common_type`, `min`, `max`, `minmax`, `isnegative_signed`, `greater_int`, `at_least_int`, `unequal_int`, `isless_int`, `isequal_int`, `within_int`, `among_int`, `greater_of_int`, `at_least_of_int`, `unequal_of_int`, `isless_of_int`, `isequal_of_int`, `within_of_int`, `among_of_int`, `ispositive`, `conj`, `transpose`, `real`, `identity`, `copy`, `adjoint`, `abs2`, `isinteger`, `isfinite`, `isreal`, `isinf`, `size`, `axes`, `ndims`, `muladd`, `fma`, `negate_signed`.

## `FamilyBits`

| Method | Arguments | It holds if | Result | What remains |
|---|---|---|---|---|
| `count_ones` | an integer of any type | `%`, `Int`, `ctpop_int` are Base's | the number of ones in x's word, as an Int, within 20 turns | nothing |
| `leading_zeros` | an integer of any type | `%`, `Int`, `ctlz_int` are Base's | the number of zeros at the top of x's word, as an Int, within 20 turns | nothing |
| `trailing_zeros` | an integer of any type | `%`, `Int`, `cttz_int` are Base's | the number of zeros at the bottom of x's word, as an Int, within 20 turns | nothing |
| `count_zeros` | an integer of any type | `count_ones`, `~` are Base's | the number of ones in (−1 − x)'s word, as an Int, within 29 turns | nothing |
| `leading_ones` | an integer of any type | `leading_zeros`, `~` are Base's | the number of zeros at the top of (−1 − x)'s word, as an Int, within 29 turns | nothing |
| `trailing_ones` | an integer of any type | `trailing_zeros`, `~` are Base's | the number of zeros at the bottom of (−1 − x)'s word, as an Int, within 29 turns | nothing |

Theorems: `count_ones`, `leading_zeros`, `trailing_zeros`, `count_zeros`, `leading_ones`, `trailing_ones`.

## `FamilyBools`

| Method | Arguments | It holds if | Result | What remains |
|---|---|---|---|---|
| `isunordered`, `signbit`, `isnan` | a `Bool` |  | false, within 4 turns | nothing |
| `>` | two `Bool`s | `<` is Base's | (not y) and x, within 8 turns | nothing |
| `>=` | two `Bool`s | `<=` is Base's | (not y) or x, within 8 turns | nothing |
| `isless` | two `Bool`s | `<` is Base's | (not x) and y, within 8 turns | nothing |
| `isequal` | two `Bool`s | `==`, `Bool` are Base's | x = y, within 10 turns | nothing |
| `isgreater` | two `Bool`s | `isless`, `isunordered` are Base's | (not y) and x, within 28 turns | nothing |
| `conj`, `transpose`, `real`, `identity`, `copy`, `abs`, `abs2`, `sign`, `isone` | a `Bool` |  | x, within 5 turns | nothing |
| `adjoint` | a `Bool` | `conj` is Base's | x, within 12 turns | nothing |
| `iszero` | a `Bool` | `!` is Base's | not x, within 7 turns | nothing |
| `isinteger`, `isfinite`, `isreal` | a `Bool` |  | true, within 4 turns | nothing |
| `isinf` | a `Bool` | `!`, `&`, `isfinite`, `isnan` are Base's | false, within 20 turns | nothing |
| `max` | two `Bool`s | `<`, `ifelse` are Base's | x or y, within 31 turns | nothing |
| `min` | two `Bool`s | `<`, `ifelse` are Base's | x and y, within 31 turns | nothing |

Theorems: `isunordered_bool`, `signbit_bool`, `isnan_bool`, `greater_bool`, `at_least_bool`, `isless_bool`, `isequal_bool`, `isgreater_bool`, `conj_bool`, `transpose_bool`, `real_bool`, `identity_bool`, `copy_bool`, `abs_bool`, `abs2_bool`, `sign_bool`, `isone_bool`, `adjoint_bool`, `iszero_bool`, `isinteger_bool`, `isfinite_bool`, `isreal_bool`, `isinf_bool`, `max_bool`, `min_bool`.

## `FamilyChars`

| Method | Arguments | It holds if | Result | What remains |
|---|---|---|---|---|
| `!=` | two `Char`s | `!`, `==` are Base's | x ≠ y, within 10 turns | nothing |
| `>` | two `Char`s | `<` is Base's | y < x, within 8 turns | nothing |
| `>=` | two `Char`s | `<=` is Base's | y ≤ x, within 8 turns | nothing |
| `identity` | a `Char` |  | x, within 5 turns | nothing |

Theorems: `unequal_chr`, `greater_chr`, `at_least_chr`, `identity_chr`.

## `FamilyMissing`

| Method | Arguments | It holds if | Result | What remains |
|---|---|---|---|---|
| `!`, `-`, `~`, `+`, `abs`, `abs2`, `adjoint`, `conj`, `float`, `imag`, `inv`, `iseven`, `isfinite`, `isinf`, `isinteger`, `isnan`, `isnegative`, `isodd`, `ispositive`, `isreal`, `iszero`, `oneunit`, `real`, `sign`, `transpose`, `zero` | `missing` | `missing` is Base's | missing, within 5 turns | nothing |
| `+`, `-`, `*`, `/`, `^`, `==`, `<`, `&`, `\|`, `xor`, `min`, `max`, `mod`, `rem` | two `missing`s | `missing` is Base's | missing, within 5 turns | nothing |
| `!=` | two `missing`s | `!`, `==` are Base's | missing, within 15 turns | nothing |
| `>` | two `missing`s | `<` is Base's | missing, within 13 turns | nothing |
| `isequal` | two `missing`s |  | true, within 4 turns | nothing |
| `isless` | two `missing`s |  | false, within 4 turns | nothing |
| `ifelse` | a `Bool`, `missing`, a `Bool` | `Core`, `getproperty` are Base's | missing if x, else z, within 19 turns | nothing |
| `ifelse` | a `Bool`, a `Bool`, `missing` | `Core`, `getproperty` are Base's | y if x, else missing, within 19 turns | nothing |
| `&` | `missing`, a `Bool` | `ifelse`, `missing` are Base's | missing if y, else false, within 27 turns | nothing |
| `\|` | `missing`, a `Bool` | `ifelse`, `missing` are Base's | true if y, else missing, within 27 turns | nothing |
| `xor` | `missing`, a `Bool` | `missing` is Base's | missing, within 5 turns | nothing |
| `&` | a `Bool`, `missing` | `ifelse`, `missing` are Base's | missing if x, else false, within 27 turns | nothing |
| `\|` | a `Bool`, `missing` | `ifelse`, `missing` are Base's | true if x, else missing, within 27 turns | nothing |
| `+`, `-`, `*`, `/`, `^`, `==`, `<`, `min`, `max`, `mod`, `rem` | `missing`, an integer of any type | `missing` is Base's | missing, within 5 turns | nothing |
| `!=` | `missing`, an integer of any type | `!`, `==` are Base's | missing, within 15 turns | nothing |
| `isequal`, `isless` | `missing`, an integer of any type |  | false, within 4 turns | nothing |
| `+`, `-`, `*`, `/`, `^`, `==`, `<`, `min`, `max`, `mod`, `rem` | an integer of any type, `missing` | `missing` is Base's | missing, within 5 turns | nothing |
| `!=` | an integer of any type, `missing` | `!`, `==` are Base's | missing, within 15 turns | nothing |
| `>` | an integer of any type, `missing` | `<` is Base's | missing, within 13 turns | nothing |
| `isequal` | an integer of any type, `missing` |  | false, within 4 turns | nothing |
| `isless` | an integer of any type, `missing` |  | true, within 4 turns | nothing |

Theorems: `turn_m`, `minus_m`, `flip_m`, `plus_m`, `abs_m`, `abs2_m`, `adjoint_m`, `conj_m`, `float_m`, `imag_m`, `inv_m`, `iseven_m`, `isfinite_m`, `isinf_m`, `isinteger_m`, `isnan_m`, `isnegative_m`, `isodd_m`, `ispositive_m`, `isreal_m`, `iszero_m`, `oneunit_m`, `real_m`, `sign_m`, `transpose_m`, `zero_m`, `plus_mm`, `minus_mm`, `times_mm`, `over_mm`, `power_mm`, `equal_mm`, `less_mm`, `both_mm`, `either_mm`, `xor_mm`, `min_mm`, `max_mm`, `mod_mm`, `rem_mm`, `unequal_mm`, `greater_mm`, `isequal_mm`, `isless_mm`, `missing_if`, `missing_unless`, `both_mb`, `either_mb`, `xor_mb`, `both_bm`, `either_bm`, `plus_mx`, `minus_mx`, `times_mx`, `over_mx`, `power_mx`, `equal_mx`, `less_mx`, `min_mx`, `max_mx`, `mod_mx`, `rem_mx`, `unequal_mx`, `isequal_mx`, `isless_mx`, `plus_xm`, `minus_xm`, `times_xm`, `over_xm`, `power_xm`, `equal_xm`, `less_xm`, `min_xm`, `max_xm`, `mod_xm`, `rem_xm`, `unequal_xm`, `greater_xm`, `isequal_xm`, `isless_xm`.

## `FamilyCasts`

| Method | Arguments | It holds if | Result | What remains |
|---|---|---|---|---|
| `%` | an integer of any type, and any integer type `T` | | `x` wrapped into `T`, within 8 turns | nothing |

Theorem: `cast`, over all 100 pairs of types.

## Not done

| Method | Arguments | Why |
|---|---|---|
| `top_set_bit` | an integer of any type | a method without a law: `sizeof(T)` |
| `isless` | two `Char`s | no lowered code: `isless(chr, chr)` |
| `isequal` | two `Char`s | no lowered code: `isequal(chr, chr)` |
| `max` | two `Char`s | a method without a law: `isless(chr chr)` |
| `min` | two `Char`s | a method without a law: `isless(chr chr)` |
| `copy` | a `Char` | no lowered code: `copy(chr)` |
| `div` | two `missing`s | a method without a law: `div(missing missing fn)` |
| `>=` | two `missing`s | a built-in function without a law: `<=(missing missing)` |
| `div` | `missing`, an integer of any type | a method without a law: `div(missing T fn)` |
| `>` | `missing`, an integer of any type | a built-in function without a law: `<(T missing)` |
| `>=` | `missing`, an integer of any type | a built-in function without a law: `<=(T missing)` |
| `div` | an integer of any type, `missing` | a method without a law: `div(T missing fn)` |
| `>=` | an integer of any type, `missing` | a built-in function without a law: `<=(missing T)` |
