# Where answers differ

Read the cells in [the rules](TABLE.md), [the sample](SAMPLE.md) and
[the variations](VARIATIONS.md). A stop leaves the question open.
The examples below isolate the changes that affect the result. Numbers
refer to the [program generator](cases.ts), starting at one in each group.
Manual and lowering references use the same source tree as [the rules for
translation](README.md).

## Julia can read one element and write another

```jl
v=[0]
i=1
v[i]+=(i=2)
```

Julia and replay throw BoundsError. The source rule finishes normally
(`bounds1`). Using `i+0` works on all three (`bounds2`). Adding parentheses
does nothing. Using `identity(i)` works too. In a method a catch makes
the difference observable without an uncaught exception (`bounds9–10`).

```jl
f(v,i)=try v[i]+=(i=2) catch; -1 end
println(f([0],1))
```

Julia and replay give −1. The source rule gives 2. A second element
turns the exception into silent corruption.

```jl
v=[0,0]
i=1
v[i]+=(i=2)
println(v[1])
```

On `index7`, the file and the replay of rc2 code print 0. The source
definition prints 2. Reading the first element worked. The store went
to the second. Use `(i=2;1)` on the right to separate the new index
from the increment. In `index1` and `index6` the Julia result is
`[0,1]` and the source result is `[1,0]`, looking at one entry at a
time. Inside a method (`index9`) the split survives. Writing `i+0`
instead (`index2` and `index10`) restores agreement. So does using a field as the index.
See also `index4`, `index8` and `update3`.

The manual gives an expansion for the arithmetic. It does not resolve
this order of side effects. The book on main, docs/rules/order.md 33–46,
requires one evaluation of the index. The source definition follows it.
JuliaLowering desugaring.jl 58–65, 636–663 and 1527 lets an identifier occur
twice. A read that has no effect can still return a different value.

```jl
a=[1]
b=a
a[1]+=(a=[2];3)
println(b[1])
```

Here even a constant index suffices. The old array holds 1 in Julia
and 4 in the source definition. See `update4` and `index12`. Saving the
array too is a design choice. The book's field example does not by itself
settle rebinding an array variable.

## Rebinding a field receiver selects a different object

```jl
mutable struct A
    x
end
f(a)=(b=a; a.x=(a=A(2);3); b.x)
println(f(A(1)))
```

Julia and replay give 1. Both Verne engines and the source rule give 3
(`receiver9`). For `+=` these become 1 and 4 (`receiver10`). The new
object has 4 in Julia but still has 2 in Verne (`mutable12`). The
ordinary store already shows the difference. It needs no arithmetic
and no duplicate read. It also happens at global scope. Parentheses
alone change nothing. For `identity(a).x` the two definition paths
give 3 (`receiver11`). With a user identity function all routes give 3
(`receiver7`).

JuliaLowering desugaring.jl 1409–1430 saves a computed receiver before
the right side. An identifier can wait until afterward. Main
lower/specs/Lower.antt 505–510 takes the receiver first. For updates
see also Desugar.antt 3515–3524. The manual (variables.md 169–174 and
231) does not choose between these orders. The book's rule for indexed
assignment does not mention properties. To match current Julia a
lowerer needs the distinction. To promise a stable target it should
keep the receiver it saw first.

## Verne can call an unrelated function instead of broadcasting

```jl
var".+" = -
println(1 .+ 2)
```

The binding changes 3 to −1 in both engines (`binding1`). Without it
even `println(1 .+ 2)` throws UndefVarError (`broadcast11`). Dotted
operators mean broadcast. See functions.md 1127–1169 and JuliaLowering
desugaring.jl 778–852. The source definition and replay give 3. Main
ast/specs/Lib.antt 398–410 leaves a dotted name. It reaches ordinary lookup.
The same fault affects arrays (`broadcast2–5`), fusion (`broadcast12`,
`dot6–10`) and other operands (`binding3–7`, `binding9–10`).

JuliaLowering compat.jl 51–59 and 452–461 treats even `var".+"(1,2)`
as dotted (`binding2`). Parentheses leave the call intact. Binding
`g=var".+"` first gives −1 on `g(1,2)`. Taking the value and using the
name directly in callee position are different. See `value1–8` for
arity, identity and explicit broadcast controls. This quoted spelling
is an observed compatibility rule. The manual unambiguously settles
`1 .+ 2`. Defining a method by `var".+"(x,y)=9` raises a syntax diagnostic
in Julia (validation.jl 742). Verne even accepts that definition (`dot1`).

## Verne lets an old binding stand in for the type being declared

```jl
struct Any<:Any end
```

Both Verne engines accept this. With X instead they throw UndefVarError.
Julia, replay and the source path raise ErrorException for both spellings.
The temporary type name binds while evaluating the supertype. See types.md
30 and 539–542 and desugaring.jl 3990–4019. A concrete type cannot be a
supertype. Verne reads the parent first (main lower/specs/Lower.antt
1352–1368). Compare `scope3`, `parent1–3`, `parent5`, `parent8` and
`parent11–12`. Recursive fields are a separate question (`parent10`).

## Which stage accounts for the older splits?

* **Unpacking.** `x=(1,2); z=(x,y)=x; println(z)` prints 1 after rc2
  lowering. The book, the source path and both engines keep the original
  pair. See variables.md 169. An assignment yields its right-hand side.
* **Closures.** In `late1`, move `local x` outside a loop, assign `x=i`
  inside and save `() -> x` twice. Calling the first closure returns 1
  after rc2 lowering. It should return 2. The source path shares the
  cell. Initializing x before the loop restores agreement. So does
  retaining just one closure conditionally (`late9`). The loop
  variable itself and a fresh let binding correctly give 1.
  See variables-and-scoping.md 238, 604–605 and 653–671,
  binding_analysis.jl 374–415 and closure_conversion.jl 293–303.
* **Exceptions.** `f(n)=try NTuple{n,Int};true catch;false end; println(f(-2))`
  prints true on rc2. Both definition paths give false (`catch10`).
  The invalid type application must throw even when its value is unused.
  The lowered code still contains it. See the book on negative lengths.
* **Aliases.** `F{N,T,U}=Tuple{NTuple{N,T},U}` followed by
  `println(F{0,Int,Bool}===Tuple{NTuple{0,Int},Bool})` should print true. It
  does in both definition paths (`alias7`). Julia prints false. The
  argument for an erased T cannot bind U. Check the converse in `alias10`.
  The full type printer in the rule's rc2 image cannot exclude an
  omitted method after the correction. Its partial output proves nothing
  about the last parameter.
* **Rounding.** `println(Float64((2^53+2)//(2^53+1)))` must give 1.0.
  Its excess over one is strictly less than half an ulp. Stock Base
  rounds the two operands separately, giving the next float after division
  in Julia and replay. Only the corrected library rounds once (`ratio8`).
  See mathematical-operations.md 546.
* **Subtype.** In `tuple_of_unions`, a triple with three different widths
  belongs to the left type. Each alternative on the right permits just
  two widths. The witness disproves inclusion (devdocs/types.md 22).
  Only the host says true.
* **Broadcast into a view.** For `x=[1,3]` the direct update
  `x[[1,1]] .+= 1` gives `[2,3]` in Julia and replay. A saved view
  `v=view(x,[1,1]); v .+= 1` gives `[3,3]` on those routes and from
  text. It reads the first write back. The source proof for the direct
  update still hits the budget (`view1–2`). Repeating the check with a
  smaller library instead exposed a coverage stop. No winner is
  prescribed for overlapping destinations (book, assignment.md 68–85).
* **Empty broadcast.** On `println(eltype(typeof.(Int[])))` replay prints
  `Core.TypeEgal{Int64}` and Julia prints `DataType`. For
  `println(eltype((x->Int).(Int[])))` replay gives Any (`broadcast9`).
  There is no mandated winner. See base/broadcast.jl 961 and
  base/promotion.jl 537 on inference estimates.
