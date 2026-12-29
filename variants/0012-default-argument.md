# Case 0012. A positional default changes an argument already given

Issue #3034 records this regression in Julia 1.14.0-rc1 and rc2.

```julia
f(x, y=(x=2), z=0) = x
println(f(1))
```

Julia prints 2. With just the first two parameters it prints 1.

## Why it qualifies

The manual translates optional arguments into forwarding methods
(`doc/src/manual/methods.md:885–901`). The call with one argument should pass
`x` first, then evaluate `(x=2)`, then pass 0. A direct call in that order
passes 1. In rc1, `JuliaLowering/src/desugaring.jl:2702–2710` binds every
missing argument except the last around the call. The wrapper reads the
given arguments only after those bindings.

## What Verne does

The wrapper saves each preceding value before evaluating a nonfinal default.
An assignment still changes what the next default sees. For
`h(x, y=(x=10; 5), z=x) = (x, y, z)`, Verne gives `h(1) == (1, 5, 10)`.
The wrapper still calls the full method directly.

Run `tests/conformance/run/function_default_forward.jl` with Julia and Verne.
Its `.out` holds rc2's output. The lower test `defaults_preserve_earlier_arguments`
checks Verne's values with both evaluators. Remove this difference when
Julia forwards the earlier values too.
