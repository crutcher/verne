# Small changes to the programs

Read a cell as stdout with one final LF suppressed. ∅ means successful completion with no output. A throw records stdout and the exception type before the host prints its diagnostic. A stop claims no answer. A checker limit leaves the result open. The mark ! means outside the rulebook. A syntax diagnostic only identifies the host message. See [the protocol](README.md).

## vector

Of 12, 11 finish from text, 12 on rc2 code, 0 by recursion and 0 by machine. All four finish on 0.

| Case | Text | On rc2 code | Recursion | Machine | rc2 |
| --- | --- | --- | --- | --- | --- |
| vector1 | `[7]` | `[7]` | stop R1017 | stop R1017 | `[7]` |
| vector2 | `[2, 3]` | `[2, 3]` | stop R1017 | stop R1017 | `[2, 3]` |
| vector3 | `[1, 2, 3]` | `[1, 2, 3]` | stop R1017 | stop R1017 | `[1, 2, 3]` |
| vector4 | `3` | `3` | stop R1017 | stop R1017 | `3` |
| vector5 | `[9]` | `[9]` | stop R1017 | stop R1017 | `[9]` |
| vector6 | `[8, 3]` | `[8, 3]` | stop R1017 | stop R1017 | `[8, 3]` |
| vector7 | `[4, 2]` | `[4, 2]` | stop R1017 | stop R1017 | `[4, 2]` |
| vector8 | `[1, 2]` | `[1, 2]` | stop R1017 | stop R1017 | `[1, 2]` |
| vector9 | `0` | `0` | stop R1017 | stop R1017 | `0` |
| vector10 | stop checker_limit | `[1.0, 2.0]` | stop R1017 | stop R1017 | `[1.0, 2.0]` |
| vector11 | `[1, 3]` | `[1, 3]` | stop R1017 | stop R1017 | `[1, 3]` |
| vector12 | `false` | `false` | stop R1017 | stop R1017 | `false` |

## tuple

Of 12, 8 finish from text, 12 on rc2 code, 12 by recursion and 12 by machine. All four finish on 8.

| Case | Text | On rc2 code | Recursion | Machine | rc2 |
| --- | --- | --- | --- | --- | --- |
| tuple1 | `(1.0,)` | `(1.0,)` | `(1.0,)` | `(1.0,)` | `(1.0,)` |
| tuple2 | `(0.0, -0.0)` | `(0.0, -0.0)` | `(0.0, -0.0)` | `(0.0, -0.0)` | `(0.0, -0.0)` |
| tuple3 | stop checker_limit | `(0.1, 1.5)` | `(0.1, 1.5)` | `(0.1, 1.5)` | `(0.1, 1.5)` |
| tuple4 | stop checker_limit | `(1.0, 2.0, 3.0)` | `(1.0, 2.0, 3.0)` | `(1.0, 2.0, 3.0)` | `(1.0, 2.0, 3.0)` |
| tuple5 | stop checker_limit | `(1.0, Inf, NaN)` | `(1.0, Inf, NaN)` | `(1.0, Inf, NaN)` | `(1.0, Inf, NaN)` |
| tuple6 | `(0.0, NaN)` | `(0.0, NaN)` | `(0.0, NaN)` | `(0.0, NaN)` | `(0.0, NaN)` |
| tuple7 | stop checker_limit | `(4.0, 5.0)` | `(4.0, 5.0)` | `(4.0, 5.0)` | `(4.0, 5.0)` |
| tuple8 | `(1, 2, 3)` | `(1, 2, 3)` | `(1, 2, 3)` | `(1, 2, 3)` | `(1, 2, 3)` |
| tuple9 | `(true, false, true)` | `(true, false, true)` | `(true, false, true)` | `(true, false, true)` | `(true, false, true)` |
| tuple10 | `(1,)` | `(1,)` | `(1,)` | `(1,)` | `(1,)` |
| tuple11 | `(1.0, 2)` | `(1.0, 2)` | `(1.0, 2)` | `(1.0, 2)` | `(1.0, 2)` |
| tuple12 | `(true, 1.0)` | `(true, 1.0)` | `(true, 1.0)` | `(true, 1.0)` | `(true, 1.0)` |

## method

Of 12, 12 finish from text, 12 on rc2 code, 12 by recursion and 12 by machine. All four finish on 12.

| Case | Text | On rc2 code | Recursion | Machine | rc2 |
| --- | --- | --- | --- | --- | --- |
| method1 | `3` | `3` | `3` | `3` | `3` |
| method2 | `9` | `9` | `9` | `9` | `9` |
| method3 | `6` | `6` | `6` | `6` | `6` |
| method4 | `2` | `2` | `2` | `2` | `2` |
| method5 | `5` | `5` | `5` | `5` | `5` |
| method6 | `3` | `3` | `3` | `3` | `3` |
| method7 | `4` | `4` | `4` | `4` | `4` |
| method8 | `8` | `8` | `8` | `8` | `8` |
| method9 | `3` | `3` | `3` | `3` | `3` |
| method10 | `1` | `1` | `1` | `1` | `1` |
| method11 | `4` | `4` | `4` | `4` | `4` |
| method12 | `5` | `5` | `5` | `5` | `5` |

## scope

Of 10, 5 finish from text, 7 on rc2 code, 5 by recursion and 5 by machine. All four finish on 5.

| Case | Text | On rc2 code | Recursion | Machine | rc2 |
| --- | --- | --- | --- | --- | --- |
| scope1 | stop form | `1` | stop unsupported | stop unsupported | `1` |
| scope2 | `true` | `true` | `true` | `true` | `true` |
| scope3 | throws ErrorException | throws ErrorException | ∅ | ∅ | throws ErrorException |
| scope4 | `true` | `true` | `true` | `true` | `true` |
| scope5 | stop form | stop lowering | stop syntax diagnostic | stop syntax diagnostic | stop syntax diagnostic |
| scope6 | stop form | stop lowering | stop syntax diagnostic | stop syntax diagnostic | stop syntax diagnostic |
| scope7 | stop translation | throws ErrorException | stop unsupported | stop unsupported | throws ErrorException |
| scope8 | `1` | `1` | `1` | `1` | `1` |
| scope9 | stop form | stop lowering | stop syntax diagnostic | stop syntax diagnostic | stop syntax diagnostic |
| scope10 | `7` | `7` | `7` | `7` | `7` |

## struct

Of 12, 11 finish from text, 11 on rc2 code, 11 by recursion and 11 by machine. All four finish on 11.

| Case | Text | On rc2 code | Recursion | Machine | rc2 |
| --- | --- | --- | --- | --- | --- |
| struct1 | `true` | `true` | `true` | `true` | `true` |
| struct2 | `false` | `false` | `false` | `false` | `false` |
| struct3 | `5` | `5` | `5` | `5` | `5` |
| struct4 | `3` | `3` | `3` | `3` | `3` |
| struct5 | `2` | `2` | `2` | `2` | `2` |
| struct6 | `3` | `3` | `3` | `3` | `3` |
| struct7 | `3` | `3` | `3` | `3` | `3` |
| struct8 | `5` | `5` | `5` | `5` | `5` |
| struct9 | stop form | stop lowering | stop syntax diagnostic | stop syntax diagnostic | stop syntax diagnostic |
| struct10 | `(2.0, 2)` | `(2.0, 2)` | `(2.0, 2)` | `(2.0, 2)` | `(2.0, 2)` |
| struct11 | `4` | `4` | `4` | `4` | `4` |
| struct12 | `true` | `true` | `true` | `true` | `true` |

## type

Of 12, 12 finish from text, 12 on rc2 code, 12 by recursion and 12 by machine. All four finish on 12.

| Case | Text | On rc2 code | Recursion | Machine | rc2 |
| --- | --- | --- | --- | --- | --- |
| type1 | `1` | `1` | `1` | `1` | `1` |
| type2 | `2` | `2` | `2` | `2` | `2` |
| type3 | `3` | `3` | `3` | `3` | `3` |
| type4 | `true` | `true` | `true` | `true` | `true` |
| type5 | `0` | `0` | `0` | `0` | `0` |
| type6 | `1` | `1` | `1` | `1` | `1` |
| type7 | `4` | `4` | `4` | `4` | `4` |
| type8 | `1` | `1` | `1` | `1` | `1` |
| type9 | `0` | `0` | `0` | `0` | `0` |
| type10 | `3` | `3` | `3` | `3` | `3` |
| type11 | `1` | `1` | `1` | `1` | `1` |
| type12 | `4` | `4` | `4` | `4` | `4` |

## rest

Of 12, 10 finish from text, 12 on rc2 code, 10 by recursion and 10 by machine. All four finish on 10.

| Case | Text | On rc2 code | Recursion | Machine | rc2 |
| --- | --- | --- | --- | --- | --- |
| rest1 | `0` | `0` | `0` | `0` | `0` |
| rest2 | `1` | `1` | `1` | `1` | `1` |
| rest3 | `(1, 2)` | `(1, 2)` | `(1, 2)` | `(1, 2)` | `(1, 2)` |
| rest4 | `2` | `2` | `2` | `2` | `2` |
| rest5 | `2` | `2` | `2` | `2` | `2` |
| rest6 | `1` | `1` | `1` | `1` | `1` |
| rest7 | `2` | `2` | `2` | `2` | `2` |
| rest8 | `1` | `1` | `1` | `1` | `1` |
| rest9 | stop form | `1` | stop unsupported | stop unsupported | `1` |
| rest10 | `1` | `1` | `1` | `1` | `1` |
| rest11 | `1` | `1` | `1` | `1` | `1` |
| rest12 | stop form | `2` | stop unsupported | stop unsupported | `2` |

## unpack

Of 12, 12 finish from text, 12 on rc2 code, 12 by recursion and 12 by machine. All four finish on 12.

| Case | Text | On rc2 code | Recursion | Machine | rc2 |
| --- | --- | --- | --- | --- | --- |
| unpack1 | `1` | `1` | `1` | `1` | `1` |
| unpack2 | `3` | `3` | `3` | `3` | `3` |
| unpack3 | `5` | `5` | `5` | `5` | `5` |
| unpack4 | `5` | `5` | `5` | `5` | `5` |
| unpack5 | `5` | `5` | `5` | `5` | `5` |
| unpack6 | `6` | `6` | `6` | `6` | `6` |
| unpack7 | `4` | `4` | `4` | `4` | `4` |
| unpack8 | `9` | `9` | `9` | `9` | `9` |
| unpack9 | `5` | `5` | `5` | `5` | `5` |
| unpack10 | `2` | `2` | `2` | `2` | `2` |
| unpack11 | `8` | `8` | `8` | `8` | `8` |
| unpack12 | `6` | `6` | `6` | `6` | `6` |

## parent

Of 12, 11 finish from text, 12 on rc2 code, 10 by recursion and 10 by machine. All four finish on 10.

| Case | Text | On rc2 code | Recursion | Machine | rc2 |
| --- | --- | --- | --- | --- | --- |
| parent1 | throws ErrorException | throws ErrorException | ∅ | ∅ | throws ErrorException |
| parent2 | throws ErrorException | throws ErrorException | ∅ | ∅ | throws ErrorException |
| parent3 | throws ErrorException | throws ErrorException | throws UndefVarError | throws UndefVarError | throws ErrorException |
| parent4 | throws ErrorException | throws ErrorException | throws ErrorException | throws ErrorException | throws ErrorException |
| parent5 | throws ErrorException | throws ErrorException | ∅ | ∅ | throws ErrorException |
| parent6 | stop form | ∅ | stop unsupported | stop unsupported | ∅ |
| parent7 | ∅ | ∅ | ∅ | ∅ | ∅ |
| parent8 | throws ErrorException | throws ErrorException | ∅ | ∅ | throws ErrorException |
| parent9 | throws ErrorException | throws ErrorException | stop R2500 | stop R2500 | throws ErrorException |
| parent10 | `true` | `true` | `true` | `true` | `true` |
| parent11 | throws ErrorException | throws ErrorException | ∅ | ∅ | throws ErrorException |
| parent12 | throws ErrorException | throws ErrorException | ∅ | ∅ | throws ErrorException |

## named

Of 12, 12 finish from text, 12 on rc2 code, 8 by recursion and 8 by machine. All four finish on 8.

| Case | Text | On rc2 code | Recursion | Machine | rc2 |
| --- | --- | --- | --- | --- | --- |
| named1 | `2` | `2` | `2` | `2` | `2` |
| named2 | `1` | `1` | `1` | `1` | `1` |
| named3 | `3` | `3` | `3` | `3` | `3` |
| named4 | `false` | `false` | `false` | `false` | `false` |
| named5 | `true` | `true` | `true` | `true` | `true` |
| named6 | `ok` | `ok` | `ok` | `ok` | `ok` |
| named7 | `4` | `4` | stop R2500 | stop R2500 | `4` |
| named8 | `7` | `7` | `7` | `7` | `7` |
| named9 | `2` | `2` | stop R1017 | stop R1017 | `2` |
| named10 | `3` | `3` | stop R1017 | stop R1017 | `3` |
| named11 | `2` | `2` | stop R1017 | stop R1017 | `2` |
| named12 | `12` | `12` | `12` | `12` | `12` |

## splat

Of 12, 12 finish from text, 12 on rc2 code, 2 by recursion and 2 by machine. All four finish on 2.

| Case | Text | On rc2 code | Recursion | Machine | rc2 |
| --- | --- | --- | --- | --- | --- |
| splat1 | `2` | `2` | stop R2500 | stop R2500 | `2` |
| splat2 | `1` | `1` | stop R2500 | stop R2500 | `1` |
| splat3 | `2` | `2` | stop R1017 | stop R1017 | `2` |
| splat4 | `3` | `3` | stop R1017 | stop R1017 | `3` |
| splat5 | `3` | `3` | stop R1017 | stop R1017 | `3` |
| splat6 | `-1` | `-1` | stop R1017 | stop R1017 | `-1` |
| splat7 | `12` | `12` | `12` | `12` | `12` |
| splat8 | `2` | `2` | stop R2500 | stop R2500 | `2` |
| splat9 | `3` | `3` | `3` | `3` | `3` |
| splat10 | `7` | `7` | stop R2500 | stop R2500 | `7` |
| splat11 | `2` | `2` | stop R1017 | stop R1017 | `2` |
| splat12 | `3` | `3` | stop R2500 | stop R2500 | `3` |

## update

Of 10, 10 finish from text, 10 on rc2 code, 0 by recursion and 0 by machine. All four finish on 0.

| Case | Text | On rc2 code | Recursion | Machine | rc2 |
| --- | --- | --- | --- | --- | --- |
| update1 | `3` | `3` | stop R1017 | stop R1017 | `3` |
| update2 | `3` | `3` | stop R1017 | stop R1017 | `3` |
| update3 | `52` | `15` | stop R1017 | stop R1017 | `15` |
| update4 | `4` | `1` | stop R1017 | stop R1017 | `1` |
| update5 | `4` | `4` | stop R1017 | stop R1017 | `4` |
| update6 | `2` | `2` | stop R1017 | stop R1017 | `2` |
| update7 | `12` | `12` | stop R1017 | stop R1017 | `12` |
| update8 | `5` | `5` | stop R1017 | stop R1017 | `5` |
| update9 | `6` | `6` | stop R1017 | stop R1017 | `6` |
| update10 | `124` | `124` | stop R1017 | stop R1017 | `124` |

## finally

Of 10, 10 finish from text, 10 on rc2 code, 9 by recursion and 9 by machine. All four finish on 9.

| Case | Text | On rc2 code | Recursion | Machine | rc2 |
| --- | --- | --- | --- | --- | --- |
| finally1 | `2` | `2` | `2` | `2` | `2` |
| finally2 | `2` | `2` | `2` | `2` | `2` |
| finally3 | `3` | `3` | `3` | `3` | `3` |
| finally4 | `7` | `7` | `7` | `7` | `7` |
| finally5 | `9` | `9` | `9` | `9` | `9` |
| finally6 | `123` | `123` | `123` | `123` | `123` |
| finally7 | `123` | `123` | `123` | `123` | `123` |
| finally8 | `13` | `13` | `13` | `13` | `13` |
| finally9 | `2` | `2` | `2` | `2` | `2` |
| finally10 | throws ErrorException | throws ErrorException | stop unclassified error | stop unclassified error | stop unclassified error |

## catch

Of 10, 10 finish from text, 10 on rc2 code, 8 by recursion and 8 by machine. All four finish on 8.

| Case | Text | On rc2 code | Recursion | Machine | rc2 |
| --- | --- | --- | --- | --- | --- |
| catch1 | `1` | `1` | `1` | `1` | `1` |
| catch2 | `2` | `2` | `2` | `2` | `2` |
| catch3 | `42` | `42` | `42` | `42` | `42` |
| catch4 | `3` | `3` | `3` | `3` | `3` |
| catch5 | `1` | `1` | `1` | `1` | `1` |
| catch6 | `2` | `2` | `2` | `2` | `2` |
| catch7 | `123` | `123` | `123` | `123` | `123` |
| catch8 | `2` | `2` | `2` | `2` | `2` |
| catch9 | `true` | `true` | stop R2500 | stop R2500 | `true` |
| catch10 | `false` | `false` | stop R2500 | stop R2500 | `true` |

## alias

Of 10, 10 finish from text, 10 on rc2 code, 0 by recursion and 0 by machine. All four finish on 0.

| Case | Text | On rc2 code | Recursion | Machine | rc2 |
| --- | --- | --- | --- | --- | --- |
| alias1 | `true` | `true` | stop unsupported | stop unsupported | `true` |
| alias2 | `true` | `true` | stop unsupported | stop unsupported | `true` |
| alias3 | `true` | `true` | stop unsupported | stop unsupported | `true` |
| alias4 | `false` | `false` | stop unsupported | stop unsupported | `false` |
| alias5 | `true` | `true` | stop unsupported | stop unsupported | `true` |
| alias6 | `true` | `true` | stop unsupported | stop unsupported | `true` |
| alias7 | `true` | `true` | stop unsupported | stop unsupported | `false` |
| alias8 | `true` | `true` | stop unsupported | stop unsupported | `true` |
| alias9 | `true` | `true` | stop unsupported | stop unsupported | `true` |
| alias10 | `false` | `false` | stop unsupported | stop unsupported | `true` |

## ratio

Of 12, 3 finish from text, 12 on rc2 code, 0 by recursion and 0 by machine. All four finish on 0.

| Case | Text | On rc2 code | Recursion | Machine | rc2 |
| --- | --- | --- | --- | --- | --- |
| ratio1 | `0.3333333333333333` | `0.3333333333333333` | stop R2500 | stop R2500 | `0.3333333333333333` |
| ratio2 | stop definition | `0.0` | stop R2500 | stop R2500 | `0.0` |
| ratio3 | `-0.3333333333333333` | `-0.3333333333333333` | stop R2500 | stop R2500 | `-0.3333333333333333` |
| ratio4 | stop definition | `Inf` | stop R2500 | stop R2500 | `Inf` |
| ratio5 | stop definition | `-Inf` | stop R2500 | stop R2500 | `-Inf` |
| ratio6 | stop definition | `9.007199254740992e15` | stop R2500 | stop R2500 | `9.007199254740992e15` |
| ratio7 | stop definition | `9.007199254740996e15` | stop R2500 | stop R2500 | `9.007199254740996e15` |
| ratio8 | `1.0` | `1.0000000000000002` | stop R2500 | stop R2500 | `1.0000000000000002` |
| ratio9 | stop checker_limit | `0.9999999999999998` | stop R2500 | stop R2500 | `0.9999999999999998` |
| ratio10 | stop search limit | `3.0744573456182584e18` | stop R2500 | stop R2500 | `3.0744573456182584e18` |
| ratio11 | stop search limit | `-3.0744573456182584e18` | stop R2500 | stop R2500 | `-3.0744573456182584e18` |
| ratio12 | stop checker_limit | `3.2526065174565133e-19` | stop R2500 | stop R2500 | `3.2526065174565133e-19` |

## index

Of 12, 12 finish from text, 12 on rc2 code, 0 by recursion and 0 by machine. All four finish on 0.

| Case | Text | On rc2 code | Recursion | Machine | rc2 |
| --- | --- | --- | --- | --- | --- |
| index1 | `1` | `0` | stop R1017 | stop R1017 | `0` |
| index2 | `1` | `1` | stop R1017 | stop R1017 | `1` |
| index3 | `1` | `1` | stop R1017 | stop R1017 | `1` |
| index4 | `1` | `0` | stop R1017 | stop R1017 | `0` |
| index5 | `1` | `1` | stop R1017 | stop R1017 | `1` |
| index6 | `0` | `1` | stop R1017 | stop R1017 | `1` |
| index7 | `2` | `0` | stop R1017 | stop R1017 | `0` |
| index8 | `2` | `3` | stop R1017 | stop R1017 | `3` |
| index9 | `1` | `0` | stop R1017 | stop R1017 | `0` |
| index10 | `1` | `1` | stop R1017 | stop R1017 | `1` |
| index11 | `1` | `1` | stop R1017 | stop R1017 | `1` |
| index12 | `1` | `0` | stop R1017 | stop R1017 | `0` |

## loop

Of 10, 10 finish from text, 10 on rc2 code, 6 by recursion and 6 by machine. All four finish on 6.

| Case | Text | On rc2 code | Recursion | Machine | rc2 |
| --- | --- | --- | --- | --- | --- |
| loop1 | `false` | `false` | `false` | `false` | `false` |
| loop2 | `true` | `true` | stop unsupported | stop unsupported | `true` |
| loop3 | `false` | `false` | `false` | `false` | `false` |
| loop4 | `true` | `true` | stop unsupported | stop unsupported | `true` |
| loop5 | `false` | `false` | `false` | `false` | `false` |
| loop6 | `true` | `true` | stop unsupported | stop unsupported | `true` |
| loop7 | `false` | `false` | `false` | `false` | `false` |
| loop8 | `false` | `false` | `false` | `false` | `false` |
| loop9 | `2` | `2` | `2` | `2` | `2` |
| loop10 | `3` | `3` | stop unsupported | stop unsupported | `3` |

## closure

Of 10, 10 finish from text, 10 on rc2 code, 1 by recursion and 1 by machine. All four finish on 1.

| Case | Text | On rc2 code | Recursion | Machine | rc2 |
| --- | --- | --- | --- | --- | --- |
| closure1 | `3` | `3` | stop unsupported | stop unsupported | `3` |
| closure2 | `5` | `5` | stop unsupported | stop unsupported | `5` |
| closure3 | `5` | `5` | stop unsupported | stop unsupported | `5` |
| closure4 | `2` | `2` | stop unsupported | stop unsupported | `2` |
| closure5 | `34` | `34` | stop unsupported | stop unsupported | `34` |
| closure6 | `2` | `2` | stop unsupported | stop unsupported | `2` |
| closure7 | `4` | `4` | stop unsupported | stop unsupported | `4` |
| closure8 | `1` | `1` | stop unsupported | stop unsupported | `1` |
| closure9 | `2` | `2` | stop unsupported | stop unsupported | `2` |
| closure10 | `3` | `3` | `3` | `3` | `3` |

## broadcast

Of 12, 9 finish from text, 11 on rc2 code, 6 by recursion and 6 by machine. All four finish on 6.

| Case | Text | On rc2 code | Recursion | Machine | rc2 |
| --- | --- | --- | --- | --- | --- |
| broadcast1 | `[1, 2]` | `[1, 2]` | stop unsupported | stop unsupported | `[1, 2]` |
| broadcast2 | `[3, 4]` | `[3, 4]` | throws UndefVarError | throws UndefVarError | `[3, 4]` |
| broadcast3 | `[4, 6]` | `[4, 6]` | throws UndefVarError | throws UndefVarError | `[4, 6]` |
| broadcast4 | `[3, 4]` | `[3, 4]` | throws UndefVarError | throws UndefVarError | `[3, 4]` |
| broadcast5 | `[3, 5]` | `[3, 5]` | throws UndefVarError | throws UndefVarError | `[3, 5]` |
| broadcast6 | `(1, 2)` | `(1, 2)` | stop unsupported | stop unsupported | `(1, 2)` |
| broadcast7 | `2` | `2` | stop unsupported | stop unsupported | `2` |
| broadcast8 | stop definition | `Int64` | stop R2500 | stop R2500 | `Int64` |
| broadcast9 | stop translation | `Any` | stop R2500 | stop R2500 | `DataType` |
| broadcast10 | stop translation | stop old method not ruled out for 670 505 49 | stop R2500 | stop R2500 | `DataType` |
| broadcast11 | `3` | `3` | throws UndefVarError | throws UndefVarError | `3` |
| broadcast12 | `7` | `7` | throws UndefVarError | throws UndefVarError | `7` |

## keyword

Of 10, 10 finish from text, 10 on rc2 code, 10 by recursion and 10 by machine. All four finish on 10.

| Case | Text | On rc2 code | Recursion | Machine | rc2 |
| --- | --- | --- | --- | --- | --- |
| keyword1 | `1010` | `1010` | `1010` | `1010` | `1010` |
| keyword2 | `101` | `101` | `101` | `101` | `101` |
| keyword3 | `12` | `12` | `12` | `12` | `12` |
| keyword4 | `10` | `10` | `10` | `10` | `10` |
| keyword5 | `a` | `a` | `a` | `a` | `a` |
| keyword6 | `1010` | `1010` | `1010` | `1010` | `1010` |
| keyword7 | `101` | `101` | `101` | `101` | `101` |
| keyword8 | `12` | `12` | `12` | `12` | `12` |
| keyword9 | `10` | `10` | `10` | `10` | `10` |
| keyword10 | `a` | `a` | `a` | `a` | `a` |

## specific

Of 10, 10 finish from text, 10 on rc2 code, 5 by recursion and 5 by machine. All four finish on 5.

| Case | Text | On rc2 code | Recursion | Machine | rc2 |
| --- | --- | --- | --- | --- | --- |
| specific1 | `2` | `2` | stop R1580 | stop R1580 | `2` |
| specific2 | `2` | `2` | stop R1580 | stop R1580 | `2` |
| specific3 | `2` | `2` | stop R1580 | stop R1580 | `2` |
| specific4 | `2` | `2` | stop R1580 | stop R1580 | `2` |
| specific5 | `2` | `2` | stop R1580 | stop R1580 | `2` |
| specific6 | `3` | `3` | `3` | `3` | `3` |
| specific7 | `3` | `3` | `3` | `3` | `3` |
| specific8 | `3` | `3` | `3` | `3` | `3` |
| specific9 | `2` | `2` | `2` | `2` | `2` |
| specific10 | `2` | `2` | `2` | `2` | `2` |

## dot

Of 10, 1 finish from text, 5 on rc2 code, 9 by recursion and 9 by machine. All four finish on 1.

| Case | Text | On rc2 code | Recursion | Machine | rc2 |
| --- | --- | --- | --- | --- | --- |
| dot1 | stop form | stop lowering | `9` | `9` | stop syntax diagnostic |
| dot2 | stop form | stop lowering | `9` | `9` | stop syntax diagnostic |
| dot3 | stop form | stop lowering | `9` | `9` | stop syntax diagnostic |
| dot4 | stop form | stop lowering | stop unsupported | stop unsupported | stop syntax diagnostic |
| dot5 | stop form | stop lowering | `3` | `3` | stop syntax diagnostic |
| dot6 | stop definition | `6` | throws UndefVarError | throws UndefVarError | `6` |
| dot7 | stop definition | `10` | throws UndefVarError | throws UndefVarError | `10` |
| dot8 | `7` | `7` | throws UndefVarError | throws UndefVarError | `7` |
| dot9 | stop definition | `7` | throws UndefVarError | throws UndefVarError | `7` |
| dot10 | stop definition | `9` | throws UndefVarError | throws UndefVarError | `9` |

## binding

Of 10, 7 finish from text, 10 on rc2 code, 10 by recursion and 10 by machine. All four finish on 7.

| Case | Text | On rc2 code | Recursion | Machine | rc2 |
| --- | --- | --- | --- | --- | --- |
| binding1 | `3` | `3` | `-1` | `-1` | `3` |
| binding2 | `3` | `3` | `-1` | `-1` | `3` |
| binding3 | stop definition | `6` | `5` | `5` | `6` |
| binding4 | stop definition | `6` | `5` | `5` | `6` |
| binding5 | `5` | `5` | `6` | `6` | `5` |
| binding6 | `7` | `7` | throws UndefVarError | throws UndefVarError | `7` |
| binding7 | stop definition | `6` | `-4` | `-4` | `6` |
| binding8 | `3` | `3` | `3` | `3` | `3` |
| binding9 | `3` | `3` | `-1` | `-1` | `3` |
| binding10 | `3` | `3` | `-1` | `-1` | `3` |

## bounds

Of 12, 11 finish from text, 12 on rc2 code, 0 by recursion and 0 by machine. All four finish on 0.

| Case | Text | On rc2 code | Recursion | Machine | rc2 |
| --- | --- | --- | --- | --- | --- |
| bounds1 | ∅ | throws BoundsError | stop R1017 | stop R1017 | throws BoundsError |
| bounds2 | ∅ | ∅ | stop R1017 | stop R1017 | ∅ |
| bounds3 | `2` | throws BoundsError | stop R1017 | stop R1017 | throws BoundsError |
| bounds4 | `2` | `2` | stop R1017 | stop R1017 | `2` |
| bounds5 | `2` | `2` | stop R1017 | stop R1017 | `2` |
| bounds6 | `2` | throws BoundsError | stop R1017 | stop R1017 | throws BoundsError |
| bounds7 | `2` | throws BoundsError | stop R1017 | stop R1017 | throws BoundsError |
| bounds8 | `2` | `2` | stop R1017 | stop R1017 | `2` |
| bounds9 | `2` | `-1` | stop R1017 | stop R1017 | `-1` |
| bounds10 | `2` | `2` | stop R1017 | stop R1017 | `2` |
| bounds11 | `2` | `2` | stop R1017 | stop R1017 | `2` |
| bounds12 | stop definition | throws BoundsError | stop R1017 | stop R1017 | throws BoundsError |

## mutable

Of 12, 12 finish from text, 12 on rc2 code, 12 by recursion and 12 by machine. All four finish on 12.

| Case | Text | On rc2 code | Recursion | Machine | rc2 |
| --- | --- | --- | --- | --- | --- |
| mutable1 | `true` | `true` | `true` | `true` | `true` |
| mutable2 | `true` | `true` | `true` | `true` | `true` |
| mutable3 | `true` | `true` | `true` | `true` | `true` |
| mutable4 | `true` | `true` | `true` | `true` | `true` |
| mutable5 | `true` | `true` | `true` | `true` | `true` |
| mutable6 | throws InexactError | throws InexactError | throws InexactError | throws InexactError | throws InexactError |
| mutable7 | `7` | `7` | `7` | `7` | `7` |
| mutable8 | `true` | `true` | `true` | `true` | `true` |
| mutable9 | `0` | `0` | `0` | `0` | `0` |
| mutable10 | `3` | `1` | `3` | `3` | `1` |
| mutable11 | `4` | `1` | `4` | `4` | `1` |
| mutable12 | `2` | `4` | `2` | `2` | `4` |

## pattern

Of 10, 10 finish from text, 10 on rc2 code, 10 by recursion and 10 by machine. All four finish on 10.

| Case | Text | On rc2 code | Recursion | Machine | rc2 |
| --- | --- | --- | --- | --- | --- |
| pattern1 | `4` | `4` | `4` | `4` | `4` |
| pattern2 | `5` | `5` | `5` | `5` | `5` |
| pattern3 | `4` | `4` | `4` | `4` | `4` |
| pattern4 | `9` | `9` | `9` | `9` | `9` |
| pattern5 | `4` | `4` | `4` | `4` | `4` |
| pattern6 | `4` | `4` | `4` | `4` | `4` |
| pattern7 | `5` | `5` | `5` | `5` | `5` |
| pattern8 | `8` | `8` | `8` | `8` | `8` |
| pattern9 | `5` | `5` | `5` | `5` | `5` |
| pattern10 | `3` | `3` | `3` | `3` | `3` |

## receiver

Of 12, 9 finish from text, 12 on rc2 code, 7 by recursion and 7 by machine. All four finish on 7.

| Case | Text | On rc2 code | Recursion | Machine | rc2 |
| --- | --- | --- | --- | --- | --- |
| receiver1 | `3` | `1` | `3` | `3` | `1` |
| receiver2 | `4` | `1` | `4` | `4` | `1` |
| receiver3 | `3` | `1` | `3` | `3` | `1` |
| receiver4 | `4` | `1` | `4` | `4` | `1` |
| receiver5 | `3` | `3` | stop R2500 | stop R2500 | `3` |
| receiver6 | stop form | `4` | stop unsupported | stop unsupported | `4` |
| receiver7 | `3` | `3` | `3` | `3` | `3` |
| receiver8 | stop form | `4` | stop unsupported | stop unsupported | `4` |
| receiver9 | `3` | `1` | `3` | `3` | `1` |
| receiver10 | `4` | `1` | `4` | `4` | `1` |
| receiver11 | `3` | `3` | stop R2500 | stop R2500 | `3` |
| receiver12 | stop form | `4` | stop unsupported | stop unsupported | `4` |

## view

Of 12, 7 finish from text, 12 on rc2 code, 0 by recursion and 0 by machine. All four finish on 0.

| Case | Text | On rc2 code | Recursion | Machine | rc2 |
| --- | --- | --- | --- | --- | --- |
| view1 | stop search limit | `[2, 3]` | stop R1017 | stop R1017 | `[2, 3]` |
| view2 | `[3, 3]` | `[3, 3]` | stop R1017 | stop R1017 | `[3, 3]` |
| view3 | stop search limit | `[2, 4]` | stop R1017 | stop R1017 | `[2, 4]` |
| view4 | `[2, 4]` | `[2, 4]` | stop R1017 | stop R1017 | `[2, 4]` |
| view5 | stop search limit | `[1, 4]` | stop R1017 | stop R1017 | `[1, 4]` |
| view6 | `[1, 6]` | `[1, 6]` | stop R1017 | stop R1017 | `[1, 6]` |
| view7 | stop search limit | `[2, 4]` | stop R1017 | stop R1017 | `[2, 4]` |
| view8 | `[2, 4]` | `[2, 4]` | stop R1017 | stop R1017 | `[2, 4]` |
| view9 | stop search limit | `[2, 4]` | stop R1017 | stop R1017 | `[2, 4]` |
| view10 | `[3, 4]` | `[3, 4]` | stop R1017 | stop R1017 | `[3, 4]` |
| view11 | `[2, 4]` | `[2, 4]` | stop R1017 | stop R1017 | `[2, 4]` |
| view12 | `[4, 3]` | `[4, 3]` | stop R1017 | stop R1017 | `[4, 3]` |

## late

Of 12, 12 finish from text, 12 on rc2 code, 0 by recursion and 0 by machine. All four finish on 0.

| Case | Text | On rc2 code | Recursion | Machine | rc2 |
| --- | --- | --- | --- | --- | --- |
| late1 | `2` | `1` | stop R1018 | stop R1018 | `1` |
| late2 | `2` | `2` | stop R1018 | stop R1018 | `2` |
| late3 | `2` | `2` | stop R1018 | stop R1018 | `2` |
| late4 | `2` | `2` | stop R1018 | stop R1018 | `2` |
| late5 | `1` | `1` | stop R1018 | stop R1018 | `1` |
| late6 | `1` | `1` | stop R1018 | stop R1018 | `1` |
| late7 | `1` | `1` | stop R1018 | stop R1018 | `1` |
| late8 | `1` | `1` | stop R1018 | stop R1018 | `1` |
| late9 | `2` | `2` | stop unsupported | stop unsupported | `2` |
| late10 | `2` | `2` | stop unsupported | stop unsupported | `2` |
| late11 | `5` | `5` | stop R1018 | stop R1018 | `5` |
| late12 | `2` | `2` | stop R1018 | stop R1018 | `2` |

## value

Of 10, 6 finish from text, 10 on rc2 code, 7 by recursion and 7 by machine. All four finish on 5.

| Case | Text | On rc2 code | Recursion | Machine | rc2 |
| --- | --- | --- | --- | --- | --- |
| value1 | `-1` | `-1` | `-1` | `-1` | `-1` |
| value2 | `true` | `true` | `true` | `true` | `true` |
| value3 | `3` | `3` | `-1` | `-1` | `3` |
| value4 | `-1` | `-1` | stop R2500 | stop R2500 | `-1` |
| value5 | stop definition | `2` | `-2` | `-2` | `2` |
| value6 | stop definition | `6` | throws MethodError | throws MethodError | `6` |
| value7 | `(3, true)` | `(3, true)` | `(-1, true)` | `(-1, true)` | `(3, true)` |
| value8 | stop definition | `-1` | stop unsupported | stop unsupported | `-1` |
| value9 | stop definition | `-1` | stop unsupported | stop unsupported | `-1` |
| value10 | `-1` | `-1` | `-1` | `-1` | `-1` |

## parameter

Of 12, 12 finish from text, 12 on rc2 code, 0 by recursion and 0 by machine. All four finish on 0.

| Case | Text | On rc2 code | Recursion | Machine | rc2 |
| --- | --- | --- | --- | --- | --- |
| parameter1 | `false` | `false` | stop R2500 | stop R2500 | `false` |
| parameter2 | `true` | `true` | stop R2500 | stop R2500 | `true` |
| parameter3 | `true` | `true` | stop R2500 | stop R2500 | `true` |
| parameter4 | `true` | `true` | stop R2500 | stop R2500 | `true` |
| parameter5 | `true` | `true` | stop R2500 | stop R2500 | `true` |
| parameter6 | `true` | `true` | stop R2500 | stop R2500 | `true` |
| parameter7 | `false` | `false` | stop R2500 | stop R2500 | `false` |
| parameter8 | `true` | `true` | stop R2500 | stop R2500 | `true` |
| parameter9 | `true` | `true` | stop R2500 | stop R2500 | `true` |
| parameter10 | `7` | `7` | stop R2500 | stop R2500 | `7` |
| parameter11 | `true` | `true` | stop unsupported | stop unsupported | `true` |
| parameter12 | `true` | `true` | stop unsupported | stop unsupported | `true` |
