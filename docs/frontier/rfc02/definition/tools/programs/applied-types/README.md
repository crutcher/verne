# Applying a type to its parameters, one after the other

A parameter can make another variable of the type disappear
(`NTuple{N,T}` at `N = 0`), and it can change the bounds of a later one
(`S <: AbstractVector{T}` at `T = Int`). A variable with new bounds is a new
object of the same name. Each argument must still reach the variable that it
was written for.

`P01` has both cases. `P02` has a struct with a bound, applied at once, in two
steps, and with a parameter that doesn't fit.

Two repairs that were each right alone broke this on 29 December: one made the
new variables, the other recognised a variable by its identity. Of the 37
programs in the sample of that day, 9 were still right. Run this folder after
every change to `applied_from` or to the substitution.
