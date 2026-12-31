# Case 0015. A keyword call reads earlier names too late

Issue #3596 records the operand order bug in Julia 1.14.0-rc2.

```julia
f(a; b=0) = a
x = 1
println(f(x; b=(x=2)))
```

Julia prints 2. With `x + 0` in place of the first `x`, it prints 1.

## Why it qualifies

Julia's own `test/keywordargs.jl:431` checks argument order. In JuliaLowering's
`desugaring.jl`, `expand_kw_call` asks `remove_argument_side_effects` to
save arguments before separating the keywords. It skips a bare name, even
when evaluating another argument can change its binding. The same mistake
can change which function is called.

## What Verne does

Read the callee first. Evaluate positional arguments and inline keywords
where written, then the entries after the semicolon. This follows the
patched JuliaLowering's `save_operand` and `expand_kw_call` (220c35a3e0).
The example prints 1 and leaves `x` equal to 2.

Compare `tests/conformance/run/kw_order.jl`, `kwcall_callee_last.jl` and
`local_callee_keywords.jl` under Julia and Verne. The .out files hold rc2's
answers. The lower tests check the corrected values and the point at which
an undefined name stops execution. Retire these differences when the
reference saves earlier reads too.
