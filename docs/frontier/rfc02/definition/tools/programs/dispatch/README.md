# Twenty choices of a method

Each script runs in its own Julia process. Most methods return a digit
to identify the choice. Read the printed digits from left to right.
A slash in the table separates output lines. Q05 catches a MethodError.
Its first two methods would both accept the second call.

From the RFC 02 folder, follow the [evaluator setup](../../../../evaluator/README.md)
and use Julia 1.14.0-rc1.

```sh
bun evaluator/count.ts programs definition/tools/programs/dispatch --cores 1
```

The count compares the wrapped run with the original script. A stop
can leave the choice untested. These examples alone cannot establish
that all relevant methods are present in an image.

| ID | What decides the call | rc1 output | Guarded run |
|---|---|---|---|
| Q01 | A union of unions overlaps on Float64. A smaller union wins on Int and Symbol. | 212 | right |
| Q02 | A bounded Vararg asks for the same signed type at each position. | 411 | right |
| Q03 | A bounded Type competes with DataType on a type object. | 212 | right |
| Q04 | A function installs a method. Only the latest world sees it during that call. | 12 / 2 | right |
| Q05 | Only the third argument distinguishes a resolving method from an ambiguity. | 3 / true | right |
| Q06 | An invariant vector element type lets two arguments share an abstract type. | 21 | right |
| Q07 | A vector of symbols has both a general and a specialized array constructor. | 2true | right |
| Q08 | The array rank sits under two more bounds. See F102. | 21 | right |
| Q09 | Named tuple conversion changes just the second field type. | falsetruetrue | right |
| Q10 | Adding equality changes what the existing isequal method does. | true / false | stops |
| Q11 | The type parameter of the callable object constrains its argument. | 212 | stops |
| Q12 | The bottom type has a method of its own below the Integer bound. | 12 | right |
| Q13 | Two tuples share a length, including zero, but can differ in element types. | 221 | right |
| Q14 | Deleting a method exposes its fallback until another method replaces it. | 2 / 1 / 3 | stops |
| Q15 | A fresh index type has a general vector method. A later one specializes on Int. | 1 / 21 | stops |
| Q16 | An explicit invoke bypasses a repeated type variable. | 21 | right |
| Q17 | Only the less specific positional method accepts the keyword. | 13 | stops |
| Q18 | A subtype reverses its parameters on the way to its supertype. | 21 | stops |
| Q19 | Nesting a type object inside a tuple gives dispatch only DataType. | 11 | right |
| Q20 | One branch of a union leaves a repeated type variable unbound. | 212 | right |

All twenty scripts exported. The evaluator matched 14. Q10, Q11, Q15
and Q18 stop because the guard cannot exclude old methods of
`getproperty` called on a new type object and a symbol. Q17 stops for
the same reason on `kwcall`. Q14 prints its first line and stops at
`jl_call_in_typeinf_world`. No completed run disagreed with rc1.

Q08 distinguishes two hazards. With the guard alone the evaluator
printed 11. It had both methods but rejected the better one when
checking the array rank against its bounds. With the change to
`number_fits` the same image prints 21.
