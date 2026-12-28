# Forty choices of a method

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
| Q10 | Adding equality changes what the existing isequal method does. | true / false | right |
| Q11 | The type parameter of the callable object constrains its argument. | 212 | right |
| Q12 | The bottom type has a method of its own below the Integer bound. | 12 | right |
| Q13 | Two tuples share a length, including zero, but can differ in element types. | 221 | right |
| Q14 | Deleting a method exposes its fallback until another method replaces it. | 2 / 1 / 3 | stops |
| Q15 | A fresh index type has a general vector method. A later one specializes on Int. | 1 / 21 | right |
| Q16 | An explicit invoke bypasses a repeated type variable. | 21 | right |
| Q17 | Only the less specific positional method accepts the keyword. | 13 | right |
| Q18 | A subtype reverses its parameters on the way to its supertype. | 21 | right |
| Q19 | Nesting a type object inside a tuple gives dispatch only DataType. | 11 | right |
| Q20 | One branch of a union leaves a repeated type variable unbound. | 212 | right |
| Q21 | A field declared as Type hides the concrete type until the call. | 12 | right |
| Q22 | Only one pair of parameters selects the integer promotion rule. | truetrue | right |
| Q23 | Inherited eltype supplies the argument for a second dispatch on a type. | truetrue | right |
| Q24 | The union satisfies the bound but is distinct from its abstract parent. | 3221 | right |
| Q25 | Two uninstantiated families have the same runtime type. | 321 | right |
| Q26 | An invariant type parameter permits an abstract type for both values. | 21 | right |
| Q27 | Equal numbers with distinct types label distinct families. | 321 | right |
| Q28 | The bound applies two levels below the type object at the call. | 121 | right |
| Q29 | Both a new concrete type and its abstract parent inherit number identity. | truetruetrue | right |
| Q30 | The exact constructor overrides the inherited method for just one child. | 211 | right |
| Q31 | The two ancestors bind the constructor argument to different types. | 12 | right |
| Q32 | A constructor naming the parent alone does not extend to a child. | 1true | right |
| Q33 | A generated constructor and a constructor on the family accept different types. | truetruetrue | right |
| Q34 | An exact constructor resolves the ambiguity between generated and inherited methods. | true / 43 | right |
| Q35 | A new method affects a call through an older function only in the latest world. | 121 / 2 | right |
| Q36 | A method added to eltype shadows the inherited fallback for one parameter. | true / falsetrue | right |
| Q37 | Adding a rule in one direction changes promotion in both directions. | true / truetrue | stops |
| Q38 | Adding a method to a callable family changes an existing instance. | 1 / 212 | right |
| Q39 | A new method meets an old one at one ambiguous call. A third resolves it. | 1 / true / 312 | right |
| Q40 | A new outer constructor changes the child alone. An explicit invoke selects its parent rule. | 1 / 211 | right |

All forty scripts exported. The evaluator matched 38. Q14 prints
its first line and stops at `jl_call_in_typeinf_world`. Q37 stops at
`promote_type(Token, Int)`. The omitted signature asks for two copies
of `Type{T}` with the same T. The image cannot name Token yet, and the
guard has no rule to discharge a repeated variable by comparing two
arguments. A failed fit alone is insufficient.

With the earlier guard, Q10, Q11, Q15 and Q18 stopped at
`getproperty` on a fresh type and Q17 at `kwcall`. All five now match.
The second twenty were written independently of the recovery rules.
Q30 and Q35 exercise choices with the relevant methods present.
The [separate reuse tests](../../rivals) ask what happens when a
specialization is missing or a world changes after export.

Q08 distinguishes two hazards. With the guard alone the evaluator
printed 11. It had both methods but rejected the better one when
checking the array rank against its bounds. With the change to
`number_fits` the same image prints 21.
