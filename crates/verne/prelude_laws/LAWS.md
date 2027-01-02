<!-- Written by tools/typescript/src/families.ts; don't edit. -->
# What is proved about Base's methods

Each row is a law: what the method returns for **every** argument of these types. An integer type is any of Julia's ten, `Int8` to `UInt128`.
`x`, `y` and `z` are the arguments in order, and the arithmetic in the column "Result" is that of whole numbers, without overflow; "wrapped" says that the result is then taken modulo 2^width, into the type's range.

- **It holds if** lists all that the record `NAME_needs` asks of a process. The theorem `NAME-body` holds in every process that keeps it. "Names" must still mean what they mean in Base. "Laws" are of functions that the method calls: each has to return, for the arguments that it gets here, what its own row says, or, if it is built in or Core's, what it returns in Julia. "Always" means that there is no record. `NAME-body` is about the method's body once it is entered: it doesn't say that a call gets to this method.
- `signbit`, `flipsign` and `abs` have one method for the signed types and one for the unsigned ones. Their bodies' theorems are `NAME_signed-body` and `NAME_unsigned-body`, and the column has the conditions of both.
- **In every program**: "yes" says that the whole call is proved for programs that run, by the theorem `NAME` in `lemmas/Program*.antt`. It holds in every process that has its `InPrograms.Here`: the process has grown from Base (`Running`, which a parsed program's start has, by computation), the type store has room for the calls' types if they aren't in it yet, and the names that the law relies on are still Base's, without a method of the program's own. `lemmas/ParsedCalls.antt` shows that for a parsed program, with a call in a function, in a loop and at the top level.
- Where that column says "no", the theorem `NAME` in `lemmas/Family*.antt` is about the whole call in one process, written out in `Warm`: Base's names as the prelude leaves them, and the types of the calls' arguments in the type store. That a running program reaches it isn't proved. `NAME-body` holds in programs all the same.
- **With fuel N**: the evaluator returns the result if it has N or more of its fuel left. That isn't the number of steps: a function that is called may use all that is left, and its caller then goes on as if it had used one. A few nested calls are enough.
- Every row is also asked of Julia 1.14.0-rc2, on edge values of every type: `bun tools/typescript/src/families.ts julia > check.jl`, then `julia-1.14 check.jl`.

The 192 laws are in `lemmas/Family*.antt`, under the names that the lists after each table give.

## `FamilyOrders`

| Method | Arguments | It holds if | Result | In every program |
|---|---|---|---|---|
| `signbit` | an integer of any type | names: `<` | x < 0, with fuel 7 | yes |
| `flipsign` | two integers of one type | names: `+`, `-`, `flipsign_int`, `ifelse`, `signbit`; laws: `ifelse`, `signbit` | −x if y < 0, else x, wrapped, with fuel 34 | no: a method with `where` |
| `abs` | an integer of any type | names: `flipsign`; laws: `flipsign` | \|x\|, wrapped, with fuel 16 | no: `flipsign`'s law isn't |
| `getproperty` | the module `Core`, `:ifelse` | names: `getglobal`; laws: `getglobal` | Core's own `ifelse`, with fuel 8 | yes |
| `ifelse` | a `Bool`, an integer of any type, an integer of any type | names: `Core`; laws: `getproperty` | y if x, else z, with fuel 19 | yes |
| `ifelse` | three `Bool`s | names: `Core`; laws: `getproperty` | y if x, else z, with fuel 19 | yes |
| `ifelse` | a `Bool`, a `Char`, a `Char` | names: `Core`; laws: `getproperty` | y if x, else z, with fuel 19 | yes |
| `isunordered`, `isnan`, `isempty` | an integer of any type | always | false, with fuel 4 | yes |
| `>` | two integers of one type | names: `<` | y < x, with fuel 8 | yes |
| `>=` | two integers of one type | names: `<=` | y ≤ x, with fuel 8 | yes |
| `!=` | two integers of one type | names: `!`, `==` | x ≠ y, with fuel 10 | yes |
| `isless` | two integers of one type | names: `<` | x < y, with fuel 8 | yes |
| `isequal` | two integers of one type | names: `==`, `Bool`; laws: Core's `typeassert` | x = y, with fuel 10 | no: a built-in function here reads the program's types |
| `in`, `∈` | two integers of one type | names: `==` | x = y, with fuel 8 | yes |
| `∋` | two integers of one type | names: `in`; laws: `in` | y = x, with fuel 16 | yes |
| `∌` | two integers of one type | names: `!`, `∋`; laws: `∋` | y ≠ x, with fuel 26 | yes |
| `∉` | two integers of one type | names: `!`, `∈`; laws: `∈` | x ≠ y, with fuel 18 | yes |
| `isgreater` | two integers of one type | names: `isless`, `isunordered`; laws: `isless`, `isunordered` | y < x, with fuel 28 | yes |
| `+%` | two integers of one type | names: `add_int` | x + y, wrapped, with fuel 8 | no: a method with `where` |
| `-%` | two integers of one type | names: `sub_int` | x − y, wrapped, with fuel 8 | no: a method with `where` |
| `*%` | two integers of one type | names: `mul_int` | x · y, wrapped, with fuel 8 | no: a method with `where` |
| `!=` | two `Bool`s | names: `!`, `==` | x ≠ y, with fuel 10 | yes |
| `-%` | an integer of any type | names: `neg_int` | −x, wrapped, with fuel 7 | yes |
| `copysign` | two unsigned integers of one type | names: `!=`, `+`, `-`, `ifelse`, `signbit`; laws: `!=`, `ifelse`, `signbit` | x, with fuel 39 | yes |
| `signequal` | two integers of one type | names: `==`, `Bool`, `signbit`; laws: Core's `typeassert`, `signbit` | (x < 0) = (y < 0), with fuel 23 | no: a built-in function here reads the program's types |
| `cmp` | two integers of one type | names: `ifelse`, `isless`; laws: `ifelse`, `isless` | −1 if x < y, else 1 if y < x, else 0, as an Int, with fuel 35 | yes |
| `promote_type` | an integer type `T`, twice | always | T, with fuel 5 | no: an argument that is a type |
| `min` | two integers of one type | names: `<`, `ifelse`; laws: `ifelse` | y if y < x, else x, with fuel 31 | no: a method with `where` |
| `max` | two integers of one type | names: `%`, `<`, `ifelse`, `promote_type`; laws: `%`, `ifelse`, `promote_type` | y if x < y, else x, with fuel 43 | no: a method with `where` |
| `minmax` | two integers of one type | names: `max`, `min`; laws: `max`, `min` | (y if y < x, else x; y if x < y, else x), with fuel 56 | no: a method with `where` could apply to a type made later |
| `isnegative` | an integer of any signed type | names: `<` | x < 0, with fuel 7 | yes |
| `>` | an integer of any type, an `Int64` | names: `<` | y < x, with fuel 8 | yes |
| `>=` | an integer of any type, an `Int64` | names: `<=` | y ≤ x, with fuel 8 | yes |
| `!=` | an integer of any type, an `Int64` | names: `!`, `==` | x ≠ y, with fuel 10 | yes |
| `isless` | an integer of any type, an `Int64` | names: `<` | x < y, with fuel 8 | yes |
| `isequal` | an integer of any type, an `Int64` | names: `==`, `Bool`; laws: Core's `typeassert` | x = y, with fuel 10 | no: a built-in function here reads the program's types |
| `in`, `∈` | an integer of any type, an `Int64` | names: `==` | x = y, with fuel 8 | yes |
| `>` | an `Int64`, an integer of any type | names: `<` | y < x, with fuel 8 | yes |
| `>=` | an `Int64`, an integer of any type | names: `<=` | y ≤ x, with fuel 8 | yes |
| `!=` | an `Int64`, an integer of any type | names: `!`, `==` | x ≠ y, with fuel 10 | yes |
| `isless` | an `Int64`, an integer of any type | names: `<` | x < y, with fuel 8 | yes |
| `isequal` | an `Int64`, an integer of any type | names: `==`, `Bool`; laws: Core's `typeassert` | x = y, with fuel 10 | no: a built-in function here reads the program's types |
| `in`, `∈` | an `Int64`, an integer of any type | names: `==` | x = y, with fuel 8 | yes |
| `ispositive` | an integer of any type | names: `>`; laws: `>` | 0 < x, with fuel 15 | yes |
| `conj`, `transpose`, `identity`, `copy` | an integer of any type | always | x, with fuel 5 | yes |
| `adjoint` | an integer of any type | names: `conj`; laws: `conj` | x, with fuel 12 | yes |
| `real` | an integer of any type | always | x, with fuel 5 | no: a method with `where` could apply to a type made later |
| `abs2` | an integer of any type | names: `*` | x · x, wrapped, with fuel 8 | yes |
| `isinteger`, `isfinite`, `isreal` | an integer of any type | always | true, with fuel 4 | yes |
| `isinf` | an integer of any type | names: `!`, `&`, `isfinite`, `isnan`; laws: `isfinite`, `isnan` | false, with fuel 20 | yes |
| `size`, `axes` | an integer of any type | always | (), with fuel 5 | yes |
| `ndims` | an integer of any type | always | 0, as an Int, with fuel 4 | no: a method with `where` could apply to a type made later |
| `muladd` | three integers of one type | names: `*`, `+` | (x · y) + z, wrapped, with fuel 11 | no: a method with `where` |
| `fma` | three integers of one type | names: `*`, `+` | (x · y) + z, wrapped, with fuel 11 | no: a method with `where` could apply to a type made later |
| `negate` | an integer of any signed type | names: `-` | −x, wrapped, with fuel 7 | yes |

Theorems: `signbit`, `flipsign`, `abs`, `core_choice`, `ifelse`, `ifelse_bool`, `ifelse_chr`, `isunordered`, `isnan`, `isempty`, `greater`, `at_least`, `unequal`, `isless`, `isequal`, `within`, `among`, `holding`, `lacking`, `outside`, `isgreater`, `plus_wrapped`, `minus_wrapped`, `times_wrapped`, `unequal_bool`, `turned`, `copysign_unsigned`, `signequal`, `cmp`, `common_type`, `min`, `max`, `minmax`, `isnegative_signed`, `greater_int`, `at_least_int`, `unequal_int`, `isless_int`, `isequal_int`, `within_int`, `among_int`, `greater_of_int`, `at_least_of_int`, `unequal_of_int`, `isless_of_int`, `isequal_of_int`, `within_of_int`, `among_of_int`, `ispositive`, `conj`, `transpose`, `identity`, `copy`, `adjoint`, `real`, `abs2`, `isinteger`, `isfinite`, `isreal`, `isinf`, `size`, `axes`, `ndims`, `muladd`, `fma`, `negate_signed`.

## `FamilyZeros`

| Method | Arguments | It holds if | Result | In every program |
|---|---|---|---|---|
| `oftype` | an integer of any type, an `Int64`, y in the range of the first one's type | names: `convert`, `isa`, `typeof`; laws: `convert`, Core's `typeassert`, `isa`, `typeof` | y, with fuel 23 | no: a built-in function here reads the program's types |
| `getproperty` | the module `Core`, `:sizeof` | names: `getglobal`; laws: `getglobal` | Core's own `sizeof`, with fuel 8 | no: a built-in function here reads the program's types |
| `sizeof` | an integer of any type | names: `Core`; laws: Core's `sizeof`, `getproperty` | the number of bytes of `T`, as an Int, with fuel 17 | no: `getproperty`'s law isn't |
| `zero` | an integer of any type | names: `oftype`; laws: `oftype` | 0, with fuel 30 | no: a method with `where` could apply to a type made later |
| `iszero` | an integer of any type | names: `==`, `zero`; laws: `zero` | x = 0, with fuel 40 | no: `zero`'s law isn't |
| `imag` | an integer of any type | names: `zero`; laws: `zero` | 0, with fuel 37 | no: `zero`'s law isn't |
| `rem` | an integer of any type, an integer type `T` | always | x, with fuel 5 | no: an argument that is a type |
| `iseven` | an integer of any type | names: `Integer`, `isinteger`, `iszero`, `rem`; laws: `Integer`, `isinteger`, `iszero` | x is even, with fuel 58 | no: `iszero`'s law isn't |
| `isodd` | an integer of any type | names: `!`, `Integer`, `isinteger`, `iszero`, `rem`; laws: `Integer`, `isinteger`, `iszero` | x is odd, with fuel 60 | no: `iszero`'s law isn't |

Theorems: `oftype`, `core_bytes`, `sizeof`, `zero`, `iszero`, `imag`, `rem_same`, `iseven`, `isodd`.

## `FamilyBits`

| Method | Arguments | It holds if | Result | In every program |
|---|---|---|---|---|
| `count_ones` | an integer of any type | names: `%`, `Int`, `ctpop_int`; laws: `%`, Core's `typeassert` | the number of ones in x's word, as an Int, with fuel 20 | no: a built-in function here reads the program's types |
| `leading_zeros` | an integer of any type | names: `%`, `Int`, `ctlz_int`; laws: `%`, Core's `typeassert` | the number of zeros at the top of x's word, as an Int, with fuel 20 | no: a built-in function here reads the program's types |
| `trailing_zeros` | an integer of any type | names: `%`, `Int`, `cttz_int`; laws: `%`, Core's `typeassert` | the number of zeros at the bottom of x's word, as an Int, with fuel 20 | no: a built-in function here reads the program's types |
| `count_zeros` | an integer of any type | names: `count_ones`, `~`; laws: `count_ones` | the number of ones in (−1 − x)'s word, as an Int, with fuel 29 | no: `count_ones`'s law isn't |
| `leading_ones` | an integer of any type | names: `leading_zeros`, `~`; laws: `leading_zeros` | the number of zeros at the top of (−1 − x)'s word, as an Int, with fuel 29 | no: `leading_zeros`'s law isn't |
| `trailing_ones` | an integer of any type | names: `trailing_zeros`, `~`; laws: `trailing_zeros` | the number of zeros at the bottom of (−1 − x)'s word, as an Int, with fuel 29 | no: `trailing_zeros`'s law isn't |
| `top_set_bit` | an integer of any type | names: `*`, `-`, `leading_zeros`, `sizeof`; laws: `leading_zeros`, `sizeof` | (8 · (the number of bytes of `T`)) − (the number of zeros at the top of x's word), wrapped, as an Int, with fuel 34 | no: `sizeof`'s law isn't |

Theorems: `count_ones`, `leading_zeros`, `trailing_zeros`, `count_zeros`, `leading_ones`, `trailing_ones`, `top_set_bit`.

## `FamilyBools`

| Method | Arguments | It holds if | Result | In every program |
|---|---|---|---|---|
| `isunordered`, `signbit`, `isnan` | a `Bool` | always | false, with fuel 4 | yes |
| `>` | two `Bool`s | names: `<` | (not y) and x, with fuel 8 | yes |
| `>=` | two `Bool`s | names: `<=` | (not y) or x, with fuel 8 | yes |
| `isless` | two `Bool`s | names: `<` | (not x) and y, with fuel 8 | yes |
| `isequal` | two `Bool`s | names: `==`, `Bool`; laws: Core's `typeassert` | x = y, with fuel 10 | no: a built-in function here reads the program's types |
| `isgreater` | two `Bool`s | names: `isless`, `isunordered`; laws: `isless`, `isunordered` | (not y) and x, with fuel 28 | yes |
| `conj`, `transpose`, `identity`, `copy`, `abs`, `abs2`, `sign`, `isone` | a `Bool` | always | x, with fuel 5 | yes |
| `adjoint` | a `Bool` | names: `conj`; laws: `conj` | x, with fuel 12 | yes |
| `real` | a `Bool` | always | x, with fuel 5 | no: a method with `where` could apply to a type made later |
| `iszero` | a `Bool` | names: `!` | not x, with fuel 7 | yes |
| `isinteger`, `isfinite`, `isreal` | a `Bool` | always | true, with fuel 4 | yes |
| `isinf` | a `Bool` | names: `!`, `&`, `isfinite`, `isnan`; laws: `isfinite`, `isnan` | false, with fuel 20 | yes |
| `max` | two `Bool`s | names: `<`, `ifelse`; laws: `ifelse` | x or y, with fuel 31 | no: a method with `where` |
| `min` | two `Bool`s | names: `<`, `ifelse`; laws: `ifelse` | x and y, with fuel 31 | no: a method with `where` |

Theorems: `isunordered_bool`, `signbit_bool`, `isnan_bool`, `greater_bool`, `at_least_bool`, `isless_bool`, `isequal_bool`, `isgreater_bool`, `conj_bool`, `transpose_bool`, `identity_bool`, `copy_bool`, `abs_bool`, `abs2_bool`, `sign_bool`, `isone_bool`, `adjoint_bool`, `real_bool`, `iszero_bool`, `isinteger_bool`, `isfinite_bool`, `isreal_bool`, `isinf_bool`, `max_bool`, `min_bool`.

## `FamilyChars`

| Method | Arguments | It holds if | Result | In every program |
|---|---|---|---|---|
| `!=` | two `Char`s | names: `!`, `==` | x ≠ y, with fuel 10 | yes |
| `>` | two `Char`s | names: `<` | y < x, with fuel 8 | yes |
| `>=` | two `Char`s | names: `<=` | y ≤ x, with fuel 8 | yes |
| `identity` | a `Char` | always | x, with fuel 5 | yes |

Theorems: `unequal_chr`, `greater_chr`, `at_least_chr`, `identity_chr`.

## `FamilyMissing`

| Method | Arguments | It holds if | Result | In every program |
|---|---|---|---|---|
| `!`, `-`, `~`, `+` | `missing` | names: `missing` | missing, with fuel 5 | no: a built-in function here reads the program's types |
| `abs`, `abs2`, `adjoint`, `conj`, `imag`, `inv`, `iseven`, `isfinite`, `isinf`, `isinteger`, `isnan`, `isnegative`, `isodd`, `ispositive`, `isreal`, `iszero`, `sign`, `transpose` | `missing` | names: `missing` | missing, with fuel 5 | yes |
| `float`, `oneunit`, `real`, `zero` | `missing` | names: `missing` | missing, with fuel 5 | no: a method with `where` could apply to a type made later |
| `+`, `-`, `*`, `/`, `^`, `==`, `<`, `&`, `\|`, `xor`, `mod`, `rem` | two `missing`s | names: `missing` | missing, with fuel 5 | no: a built-in function here reads the program's types |
| `min`, `max` | two `missing`s | names: `missing` | missing, with fuel 5 | no: a method with `where` could apply to a type made later |
| `!=` | two `missing`s | names: `!`, `==`; laws: `!`, `==` | missing, with fuel 15 | no: `==`'s law isn't |
| `>` | two `missing`s | names: `<`; laws: `<` | missing, with fuel 13 | no: `<`'s law isn't |
| `isequal` | two `missing`s | always | true, with fuel 4 | no: a built-in function here reads the program's types |
| `isless` | two `missing`s | always | false, with fuel 4 | no: a built-in function here reads the program's types |
| `ifelse` | a `Bool`, `missing`, a `Bool` | names: `Core`; laws: Core's `ifelse`, `getproperty` | missing if x, else z, with fuel 19 | no: a built-in function here reads the program's types |
| `ifelse` | a `Bool`, a `Bool`, `missing` | names: `Core`; laws: Core's `ifelse`, `getproperty` | y if x, else missing, with fuel 19 | no: a built-in function here reads the program's types |
| `&` | `missing`, a `Bool` | names: `ifelse`, `missing`; laws: `ifelse` | missing if y, else false, with fuel 27 | no: a built-in function here reads the program's types |
| `\|` | `missing`, a `Bool` | names: `ifelse`, `missing`; laws: `ifelse` | true if y, else missing, with fuel 27 | no: a built-in function here reads the program's types |
| `xor` | `missing`, a `Bool` | names: `missing` | missing, with fuel 5 | no: a built-in function here reads the program's types |
| `&` | a `Bool`, `missing` | names: `ifelse`, `missing`; laws: `ifelse` | missing if x, else false, with fuel 27 | no: a built-in function here reads the program's types |
| `\|` | a `Bool`, `missing` | names: `ifelse`, `missing`; laws: `ifelse` | true if x, else missing, with fuel 27 | no: a built-in function here reads the program's types |
| `+`, `-`, `*`, `/`, `^`, `==`, `<`, `mod`, `rem` | `missing`, an integer of any type | names: `missing` | missing, with fuel 5 | no: a built-in function here reads the program's types |
| `min`, `max` | `missing`, an integer of any type | names: `missing` | missing, with fuel 5 | yes |
| `!=` | `missing`, an integer of any type | names: `!`, `==`; laws: `!`, `==` | missing, with fuel 15 | no: `==`'s law isn't |
| `isequal`, `isless` | `missing`, an integer of any type | always | false, with fuel 4 | no: a built-in function here reads the program's types |
| `+`, `-`, `*`, `/`, `^`, `==`, `<`, `mod`, `rem` | an integer of any type, `missing` | names: `missing` | missing, with fuel 5 | no: a built-in function here reads the program's types |
| `min`, `max` | an integer of any type, `missing` | names: `missing` | missing, with fuel 5 | yes |
| `!=` | an integer of any type, `missing` | names: `!`, `==`; laws: `!`, `==` | missing, with fuel 15 | no: `==`'s law isn't |
| `>` | an integer of any type, `missing` | names: `<`; laws: `<` | missing, with fuel 13 | no: `<`'s law isn't |
| `isequal` | an integer of any type, `missing` | always | false, with fuel 4 | no: a built-in function here reads the program's types |
| `isless` | an integer of any type, `missing` | always | true, with fuel 4 | no: a built-in function here reads the program's types |

Theorems: `turn_m`, `minus_m`, `flip_m`, `plus_m`, `abs_m`, `abs2_m`, `adjoint_m`, `conj_m`, `imag_m`, `inv_m`, `iseven_m`, `isfinite_m`, `isinf_m`, `isinteger_m`, `isnan_m`, `isnegative_m`, `isodd_m`, `ispositive_m`, `isreal_m`, `iszero_m`, `sign_m`, `transpose_m`, `float_m`, `oneunit_m`, `real_m`, `zero_m`, `plus_mm`, `minus_mm`, `times_mm`, `over_mm`, `power_mm`, `equal_mm`, `less_mm`, `both_mm`, `either_mm`, `xor_mm`, `mod_mm`, `rem_mm`, `min_mm`, `max_mm`, `unequal_mm`, `greater_mm`, `isequal_mm`, `isless_mm`, `missing_if`, `missing_unless`, `both_mb`, `either_mb`, `xor_mb`, `both_bm`, `either_bm`, `plus_mx`, `minus_mx`, `times_mx`, `over_mx`, `power_mx`, `equal_mx`, `less_mx`, `mod_mx`, `rem_mx`, `min_mx`, `max_mx`, `unequal_mx`, `isequal_mx`, `isless_mx`, `plus_xm`, `minus_xm`, `times_xm`, `over_xm`, `power_xm`, `equal_xm`, `less_xm`, `mod_xm`, `rem_xm`, `min_xm`, `max_xm`, `unequal_xm`, `greater_xm`, `isequal_xm`, `isless_xm`.

## `FamilyCasts`

| Method | Arguments | It holds if | Result | In every program |
|---|---|---|---|---|
| `%` | an integer of any type, and any integer type `T` | names: `T`, and one of `trunc_int`, `bitcast`, `sext_int`, `convert`, by the two types; laws: the same one. Always, if `x` is a `T` | `x` wrapped into `T`, with fuel 8 | no: an argument that is a type |

Theorem: `cast`, over all 100 pairs of types. Its bodies' theorems are `cast-body`, with the record `cast_needs`, and `same-body`.

## `FamilyTypes`

A type, and conversions from one type to another.

| Method | Arguments | It holds if | Result | In every program |
|---|---|---|---|---|
| `typeof` | an integer of any type | always | its type, with fuel 0 | no: it reads the program's types |
| `isa` | an integer of any type, and any integer type `T` | always | whether x's type is `T`, with fuel 0 | no: it reads the program's types |
| Core's `typeassert` | an integer of any type, and its type | always | x, with fuel 0 | no: it reads the program's types |
| `convert` | any integer type `T`, and an integer of any type that is in `T`'s range | always | x as a `T`, with fuel 0 | no: it reads the program's types |
| `Integer` | an integer of any type | always | x, with fuel 0 | no: it reads the program's types |
| `T`, any integer type | an integer of any type that is in `T`'s range | always | x as a `T`, with fuel 0 | yes |
| `rem` | an integer of any type, and the `Int64` 2 | always | x's remainder by 2, with x's sign, in x's type, or if that has fewer than 64 bits in `Int64`, or `UInt64` for an unsigned one, with fuel 0 | yes |
| Core's `sizeof` | an integer of any type | always | its width in bytes, with fuel 0 | no: it reads the program's types |

These functions are built in, so a call of one enters no method. Theorems: `typeof-is`, `isa-is`, `asserted`, `convert-is`, `integer`, `made`, `rem-two`, `bytes-of`. They are counted with the built-in functions' laws and not among the 192 above.

## Not done

"No lowered code" says that Verne itself refuses the call, so that there is no method to read.

| Method | Arguments | Why |
|---|---|---|
| `one` | an integer of any type | no lowered code: `one(T)` |
| `oneunit` | an integer of any type | an operand: `?unreachable` |
| `isone` | an integer of any type | a method without a law: `one(T)` |
| `sign` | an integer of any type | a method without a law: `one(T)` |
| `widen` | an integer of any type | a method without a law: `widen(type:T)` |
| `clamp` | three integers of one type | a method without a law: `promote_type(type:T type:T type:T)` |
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
