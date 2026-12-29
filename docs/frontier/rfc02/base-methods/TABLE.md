# What each call does in Verne’s small Base

117 distinct combinations of written name and argument types from 120 requests. 63 returned through Julia source, 14 answered by a builtin, 8 raised MethodError, 32 stopped in Verne.
Each linked theorem covers **every input** of that signature. Two links mark a repeated request.
The first section gives the successful calls through Julia code. File lines refer to the
Julia Base source pins in the small prelude. See the [scope and command](README.md).

Read x, y and z as arguments in order. For tuple searches, typeof(…) names the predicate. The tuple is
(x, y), indexed from 1. In numbers, false means 0 and true means 1. For an integer t, signed(t)
is its residue modulo 2⁶⁴ in −2⁶³…2⁶³−1. Char uses its packed 32-bit word, including malformed
words. For a valid character the isdigit test means ASCII digits 0 through 9. For malformed words,
use the interval shown. An overflow pair gives the wrapped result followed by a Bool.

## Returned through Julia source (63)

The evaluator entered the method at the given line and it returned.

| Julia signature | Result for every input | Entry | Proof |
|---|---|---|---|
| `!=(Int64, Int64)` | x ≠ y (Bool) | operators.jl line 323 | [row01](Rows.antt#L30), [extra01](Rows.antt#L414) |
| `>(Int64, Int64)` | x > y (Bool) | operators.jl line 428 | [row04](Rows.antt#L66), [extra17](Rows.antt#L582) |
| `>=(Int64, Int64)` | x ≥ y (Bool) | operators.jl line 484 | [row05](Rows.antt#L78), [extra33](Rows.antt#L753) |
| `!=(Int64, UInt8)` | x ≠ y (Bool) | operators.jl line 323 | [extra02](Rows.antt#L426) |
| `!=(Int64, Bool)` | x ≠ y (Bool) | operators.jl line 323 | [extra03](Rows.antt#L438) |
| `!=(Int64, Char)` | always true (Bool) | operators.jl line 323 | [extra04](Rows.antt#L447) |
| `!=(UInt8, Int64)` | x ≠ y (Bool) | operators.jl line 323 | [extra05](Rows.antt#L459) |
| `!=(UInt8, UInt8)` | x ≠ y (Bool) | operators.jl line 323 | [extra06](Rows.antt#L471) |
| `!=(UInt8, Bool)` | x ≠ y (Bool) | operators.jl line 323 | [extra07](Rows.antt#L483) |
| `!=(UInt8, Char)` | always true (Bool) | operators.jl line 323 | [extra08](Rows.antt#L492) |
| `!=(Bool, Int64)` | x ≠ y (Bool) | operators.jl line 323 | [extra09](Rows.antt#L504) |
| `!=(Bool, UInt8)` | x ≠ y (Bool) | operators.jl line 323 | [extra10](Rows.antt#L516) |
| `!=(Bool, Bool)` | x ≠ y (Bool) | operators.jl line 323 | [extra11](Rows.antt#L525) |
| `!=(Bool, Char)` | always true (Bool) | operators.jl line 323 | [extra12](Rows.antt#L534) |
| `!=(Char, Int64)` | always true (Bool) | operators.jl line 323 | [extra13](Rows.antt#L543) |
| `!=(Char, UInt8)` | always true (Bool) | operators.jl line 323 | [extra14](Rows.antt#L552) |
| `!=(Char, Bool)` | always true (Bool) | operators.jl line 323 | [extra15](Rows.antt#L561) |
| `!=(Char, Char)` | x ≠ y (Bool) | operators.jl line 323 | [extra16](Rows.antt#L570) |
| `>(Int64, UInt8)` | x > y (Bool) | operators.jl line 428 | [extra18](Rows.antt#L594) |
| `>(Int64, Bool)` | x > y (Bool) | operators.jl line 428 | [extra19](Rows.antt#L606) |
| `>(UInt8, Int64)` | x > y (Bool) | operators.jl line 428 | [extra21](Rows.antt#L627) |
| `>(UInt8, UInt8)` | x > y (Bool) | operators.jl line 428 | [extra22](Rows.antt#L639) |
| `>(UInt8, Bool)` | x > y (Bool) | operators.jl line 428 | [extra23](Rows.antt#L651) |
| `>(Bool, Int64)` | x > y (Bool) | operators.jl line 428 | [extra25](Rows.antt#L672) |
| `>(Bool, UInt8)` | x > y (Bool) | operators.jl line 428 | [extra26](Rows.antt#L684) |
| `>(Bool, Bool)` | x > y (Bool) | operators.jl line 428 | [extra27](Rows.antt#L696) |
| `>(Char, Char)` | x > y (Bool) | operators.jl line 428 | [extra32](Rows.antt#L741) |
| `>=(Int64, UInt8)` | x ≥ y (Bool) | operators.jl line 484 | [extra34](Rows.antt#L765) |
| `>=(Int64, Bool)` | x ≥ y (Bool) | operators.jl line 484 | [extra35](Rows.antt#L777) |
| `>=(UInt8, Int64)` | x ≥ y (Bool) | operators.jl line 484 | [extra37](Rows.antt#L798) |
| `>=(UInt8, UInt8)` | x ≥ y (Bool) | operators.jl line 484 | [extra38](Rows.antt#L810) |
| `>=(UInt8, Bool)` | x ≥ y (Bool) | operators.jl line 484 | [extra39](Rows.antt#L822) |
| `>=(Bool, Int64)` | x ≥ y (Bool) | operators.jl line 484 | [extra41](Rows.antt#L843) |
| `>=(Bool, UInt8)` | x ≥ y (Bool) | operators.jl line 484 | [extra42](Rows.antt#L855) |
| `>=(Bool, Bool)` | x ≥ y (Bool) | operators.jl line 484 | [extra43](Rows.antt#L867) |
| `>=(Char, Char)` | x ≥ y (Bool) | operators.jl line 484 | [extra48](Rows.antt#L915) |
| `Base.checked_abs(UInt8)` | x (UInt8) | checked.jl line 100 | [extra50](Rows.antt#L933) |
| `Base.checked_abs(Bool)` | x (Bool) | checked.jl line 101 | [extra51](Rows.antt#L942) |
| `Base.add_with_overflow(Int64, Int64)` | (signed(x + y), x + y outside Int64) | checked.jl line 109 | [extra52](Rows.antt#L954) |
| `Base.add_with_overflow(UInt8, UInt8)` | ((x + y) mod 256, x + y outside 0…255) | checked.jl line 110 | [extra53](Rows.antt#L966) |
| `Base.sub_with_overflow(Int64, Int64)` | (signed(x − y), x − y outside Int64) | checked.jl line 157 | [extra55](Rows.antt#L987) |
| `Base.sub_with_overflow(UInt8, UInt8)` | ((x − y) mod 256, x − y outside 0…255) | checked.jl line 158 | [extra56](Rows.antt#L999) |
| `Base.sub_with_overflow(Bool, Bool)` | (x − y as Int64, false) | checked.jl line 159 | [extra57](Rows.antt#L1011) |
| `Base.mul_with_overflow(Int64, Int64)` | (signed(x × y), x × y outside Int64) | checked.jl line 181 | [extra58](Rows.antt#L1023) |
| `Base.mul_with_overflow(UInt8, UInt8)` | ((x × y) mod 256, x × y outside 0…255) | checked.jl line 182 | [extra59](Rows.antt#L1035) |
| `findfirst(typeof(!), Tuple{Bool,Bool})` | first false position, or nothing | tuple.jl line 535 | [extra61](Rows.antt#L1056) |
| `findlast(typeof(!), Tuple{Bool,Bool})` | last false position, or nothing | tuple.jl line 537 | [extra62](Rows.antt#L1068) |
| `Base.checked_add(Int64)` | x (Int64) | checked.jl line 135 | [extra65](Rows.antt#L1101) |
| `Base.checked_add(UInt8)` | x (UInt8) | checked.jl line 135 | [extra66](Rows.antt#L1110) |
| `Base.checked_add(Bool)` | 0 for false and 1 for true (Int64) | checked.jl line 136 | [extra67](Rows.antt#L1119) |
| `Base.checked_add(Char)` | x (Char) | checked.jl line 135 | [extra68](Rows.antt#L1128) |
| `Base.checked_mul(Int64)` | x (Int64) | checked.jl line 240 | [extra69](Rows.antt#L1137) |
| `Base.checked_mul(UInt8)` | x (UInt8) | checked.jl line 240 | [extra70](Rows.antt#L1146) |
| `Base.checked_mul(Bool)` | x (Bool) | checked.jl line 240 | [extra71](Rows.antt#L1155) |
| `Base.checked_mul(Char)` | x (Char) | checked.jl line 240 | [extra72](Rows.antt#L1164) |
| `isnothing(Int64)` | always false (Bool) | some.jl line 67 | [extra73](Rows.antt#L1173) |
| `isnothing(UInt8)` | always false (Bool) | some.jl line 67 | [extra74](Rows.antt#L1182) |
| `isnothing(Bool)` | always false (Bool) | some.jl line 67 | [extra75](Rows.antt#L1191) |
| `isnothing(Char)` | always false (Bool) | some.jl line 67 | [extra76](Rows.antt#L1200) |
| `ismissing(Int64)` | always false (Bool) | essentials.jl line 1549 | [extra77](Rows.antt#L1209) |
| `ismissing(UInt8)` | always false (Bool) | essentials.jl line 1549 | [extra78](Rows.antt#L1218) |
| `ismissing(Bool)` | always false (Bool) | essentials.jl line 1549 | [extra79](Rows.antt#L1227) |
| `ismissing(Char)` | always false (Bool) | essentials.jl line 1549 | [extra80](Rows.antt#L1236) |

## Answered by a builtin (14)

These calls returned directly. No Julia method body ran at entry.

| Julia signature | Result for every input | Entry | Proof |
|---|---|---|---|
| `<(Int64, Int64)` | x < y (Bool) | Builtin 16 | [row02](Rows.antt#L42) |
| `<=(Int64, Int64)` | x ≤ y (Bool) | Builtin 17 | [row03](Rows.antt#L54) |
| `xor(Bool, Bool)` | x ≠ y (Bool) | Builtin 11 | [row19](Rows.antt#L204) |
| `isascii(Char)` | x < 2³¹ and x mod 2²⁴ = 0 (Bool) | Builtin 95 | [row26](Rows.antt#L267) |
| `isdigit(Char)` | 48·2²⁴ ≤ x ≤ 57·2²⁴ (Bool) | Builtin 92 | [row27](Rows.antt#L276) |
| `==(Int64, Int64)` | x = y (Bool) | Builtin 15 | [row28](Rows.antt#L288) |
| `!(Bool)` | not x (Bool) | Builtin 20 | [row30](Rows.antt#L306) |
| `&(Bool, Bool)` | x and y (Bool) | Builtin 9 | [row31](Rows.antt#L315) |
| `\|(Bool, Bool)` | x or y (Bool) | Builtin 10 | [row32](Rows.antt#L324) |
| `⊻(Bool, Bool)` | x ≠ y (Bool) | Builtin 11 | [row33](Rows.antt#L333) |
| `+(UInt8, UInt8)` | (x + y) mod 256 (UInt8) | Builtin 1 | [row34](Rows.antt#L345) |
| `-(Int64)` | signed(−x), including −2⁶³ → −2⁶³ (Int64) | Builtin 2 | [row35](Rows.antt#L354) |
| `*(Int64, Int64)` | signed(x × y) (Int64) | Builtin 3 | [row36](Rows.antt#L363) |
| `~(UInt8)` | 255 − x (UInt8) | Builtin 21 | [row37](Rows.antt#L375) |

## Julia’s MethodError (8)

The call raised the indicated language exception in Verne. A file line marks entry into Julia code.

| Julia signature | Result for every input | Entry | Proof |
|---|---|---|---|
| `>(Int64, Char)` | MethodError for isless(y, x) at `<` in body 128 instruction 4 | operators.jl line 428 | [extra20](Rows.antt#L615) |
| `>(Bool, Char)` | MethodError for isless(y, x) at `<` in body 128 instruction 4 | operators.jl line 428 | [extra28](Rows.antt#L705) |
| `>(Char, Int64)` | MethodError for isless(y, x) at `<` in body 128 instruction 4 | operators.jl line 428 | [extra29](Rows.antt#L714) |
| `>(Char, Bool)` | MethodError for isless(y, x) at `<` in body 128 instruction 4 | operators.jl line 428 | [extra31](Rows.antt#L732) |
| `>=(Int64, Char)` | MethodError for isless(y, x) at `<=` in body 130 instruction 4 | operators.jl line 484 | [extra36](Rows.antt#L786) |
| `>=(Bool, Char)` | MethodError for isless(y, x) at `<=` in body 130 instruction 4 | operators.jl line 484 | [extra44](Rows.antt#L876) |
| `>=(Char, Int64)` | MethodError for isless(y, x) at `<=` in body 130 instruction 4 | operators.jl line 484 | [extra45](Rows.antt#L885) |
| `>=(Char, Bool)` | MethodError for isless(y, x) at `<=` in body 130 instruction 4 | operators.jl line 484 | [extra47](Rows.antt#L903) |

## Stopped in Verne (32)

A name was missing (R2500) or a call was unsupported. These rows give no answer for full Julia.

| Julia signature | Result for every input | Entry | Proof |
|---|---|---|---|
| `max(Int64, Int64)` | Missing name `max` | Name lookup | [row06](Rows.antt#L87) |
| `min(Int64, Int64)` | Missing name `min` | Name lookup | [row07](Rows.antt#L96) |
| `minmax(Int64, Int64)` | Missing name `minmax` | Name lookup | [row08](Rows.antt#L105) |
| `abs(Int64)` | Missing name `abs` | Name lookup | [row09](Rows.antt#L114) |
| `sign(Int64)` | Missing name `sign` | Name lookup | [row10](Rows.antt#L123) |
| `signbit(Int64)` | Missing name `signbit` | Name lookup | [row11](Rows.antt#L132) |
| `iszero(Int64)` | Missing name `iszero` | Name lookup | [row12](Rows.antt#L141) |
| `isone(Int64)` | Missing name `isone` | Name lookup | [row13](Rows.antt#L150) |
| `iseven(Int64)` | Missing name `iseven` | Name lookup | [row14](Rows.antt#L159) |
| `isodd(Int64)` | Missing name `isodd` | Name lookup | [row15](Rows.antt#L168) |
| `zero(Int64)` | Missing name `zero` | Name lookup | [row16](Rows.antt#L177) |
| `one(Int64)` | Missing name `one` | Name lookup | [row17](Rows.antt#L186) |
| `ifelse(Bool, Int64, Int64)` | Missing name `ifelse` | Name lookup | [row18](Rows.antt#L195) |
| `flipsign(Int64, Int64)` | Missing name `flipsign` | Name lookup | [row20](Rows.antt#L213) |
| `copysign(Int64, Int64)` | Missing name `copysign` | Name lookup | [row21](Rows.antt#L222) |
| `cmp(Int64, Int64)` | Unsupported call to `cmp` | Builtin 67 | [row22](Rows.antt#L231) |
| `isless(Int64, Int64)` | Unsupported call to `isless` | Builtin 52 | [row23](Rows.antt#L240) |
| `clamp(Int64, Int64, Int64)` | Missing name `clamp` | Name lookup | [row24](Rows.antt#L249) |
| `widen(UInt8)` | Missing name `widen` | Name lookup | [row25](Rows.antt#L258) |
| `isequal(Int64, Int64)` | Unsupported call to `isequal` | Builtin 51 | [row29](Rows.antt#L297) |
| `isfinite(Int64)` | Missing name `isfinite` | Name lookup | [row38](Rows.antt#L384) |
| `isnan(Int64)` | Missing name `isnan` | Name lookup | [row39](Rows.antt#L393) |
| `isinf(Int64)` | Missing name `isinf` | Name lookup | [row40](Rows.antt#L402) |
| `>(UInt8, Char)` | Unsupported call to `<` in body 128 instruction 4 | operators.jl line 428 | [extra24](Rows.antt#L660) |
| `>(Char, UInt8)` | Unsupported call to `<` in body 128 instruction 4 | operators.jl line 428 | [extra30](Rows.antt#L723) |
| `>=(UInt8, Char)` | Unsupported call to `<=` in body 130 instruction 4 | operators.jl line 484 | [extra40](Rows.antt#L831) |
| `>=(Char, UInt8)` | Unsupported call to `<=` in body 130 instruction 4 | operators.jl line 484 | [extra46](Rows.antt#L894) |
| `Base.checked_abs(Int64)` | Missing name `ifelse` in body 42 instruction 3 | checked.jl line 94 | [extra49](Rows.antt#L924) |
| `Base.add_with_overflow(Bool, Bool)` | Missing name `+%` in body 47 instruction 1 | checked.jl line 111 | [extra54](Rows.antt#L975) |
| `Base.mul_with_overflow(Bool, Bool)` | Missing name `*%` in body 64 instruction 1 | checked.jl line 183 | [extra60](Rows.antt#L1044) |
| `Base._findfirst_loop(typeof(!), Tuple{Bool,Bool})` | Missing name `eachindex` in body 139 instruction 1 | tuple.jl line 529 | [extra63](Rows.antt#L1080) |
| `Base._findlast_loop(typeof(!), Tuple{Bool,Bool})` | Unsupported call to `reverse` in body 143 instruction 7 | tuple.jl line 542 | [extra64](Rows.antt#L1092) |
