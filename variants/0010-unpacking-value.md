# Case 0010: an assignment that unpacks into its own right-hand side has the wrong value

- **Issue:** #3035 (`upstream-julia`); upstream, a repair is open:
  [JuliaLang/julia#66178](https://github.com/JuliaLang/julia/pull/66178)
- **Julia:** 1.14.0-rc1 and rc2, `JuliaLowering/src/desugaring.jl` (a right-hand side that is a variable
  isn't copied in a chain of assignments); the same in 1.10 to 1.13
- **Applies to:** the lowering of a chain of assignments with a tuple on the left
- **Decided by:** the pull request for #3071. Verne already gave the right answer, so the case records it
  and changes no behaviour.

## The bug

```julia
julia> x = (1, 2);

julia> z = (x, y) = x;

julia> z
1
```

`z` should be `(1, 2)`. The unpacking sets `x` to 1, and Julia then reads `x` again to set `z`.

## Why it qualifies

1. **Shown:** the reproduction, and the cause in the source.
2. **Recorded:** #3035.
3. **Obvious fix:** the manual says that an assignment is an expression equal to its right-hand side
   ("Assignment expressions and assignment versus mutation"), so the value has to be kept before the
   unpacking starts.

## What Verne does

It prints `(1, 2)`. The program is `tests/conformance/run/rule_unpacking_value.jl`, printed from the
rulebook's [entry](../docs/rules/assignment.md), and `tests/conformance/run/known_differences.txt` says that
it differs from Julia. #3035 has three more forms: Verne is right on the nested one too
(`((x, y), z) = x`), and refuses the two with a splat.

## A setter can change the name too

In #3668, `x = b[1] = y` passes 6 to a setter that changes `y` to 99.
Julia 1.14.0-rc2 reads the name again and gives `x` the value 99. The
same assignment rule applies to every link, including a field, a typed
variable or a declaration. Verne saves 6 before the first store and returns
it after the last. See `tests/conformance/run/setindex_name_chain_reread.jl`.
