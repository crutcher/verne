# What Julia prints

| File | Julia 1.14.0-rc2 | Verne at `92cd401b1` |
|---|---|---|
| [reuse.jl](reuse.jl): changes between calls | 7 7 21 99 | 7 7, then refuses the replaced `<` (R1584) |
| [world.jl](world.jl): a function replaced while its caller runs | 7 7 7 99 7 99 | 7 7, then refuses `eval` (R2500) |

[The check](../README.md#check-it) runs both files in both.
