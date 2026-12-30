# Case 0017. A macro doesn't see what the statement before it defined

Issue #3060 records this regression in Julia 1.14.0-rc1 and rc2.

```julia
module M
const K = 1
macro change(); Core.eval(__module__, :(const K = 2)); esc(Expr(:toplevel)); end
macro pick(); :(println($K)); end
@change
@pick
end
```

Julia prints 1. If the last two lines stand in a file that the module includes, or if `7` stands
between them, it prints 2. It also prints 2 if `@change` returns `nothing` instead of an empty `toplevel`.

## Why it qualifies

The manual (`doc/src/manual/worldage.md:80–86`) lists what raises the world age, and "The start of
every top-level statement" is on the list. `@pick` is a statement of the module after `@change`, so
it sees `K` as 2. Julia 1.12.6 and 1.13.5 print 2 in both places, and so does rc2 with its older
lowerer (`JULIA_USE_FLISP_LOWERING=1`). So 2 isn't open to argument.

The cause is in rc2's `JuliaLowering/src/eval.jl`. `_eval` reads the world once for each call of
`lower_step` (lines 853–855), and `lower_step` expands macros in it. If an expansion is a `toplevel`,
`lower_step` calls itself for the parts with the same world (line 128), and again when no part is
left (line 114). An empty `toplevel` has no parts, so the next statement is expanded in the world
from before `@change`. We ran two copies of `lower_step` on this module. The unchanged one prints 1.
The one that reads the newest world in these two calls prints 2.

## What Verne does

It expands every top-level statement in the newest world, wherever the statement stands, also as a
part of a returned `toplevel` (RFC 07, decision 1). So the example prints 2 in both places.

This isn't built yet. A program's own macros are refused until #1448, which brings the test with rc2's
answer in its `.out`. Remove this difference when Julia prints 2.
