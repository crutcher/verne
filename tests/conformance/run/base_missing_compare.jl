# Three-valued `==`, and `isequal`, `<` and `isless` with `missing`, from rc1's `base/missing.jl:74-88`
# (#3194); `coalesce` from `base/missing.jl:420-422`.
println(missing == missing, " ", missing == 1, " ", 1 == missing)
println(missing == 2.5, " ", "a" == missing, " ", missing == nothing, " ", (1, 2) == missing)
println(isequal(missing, missing), " ", isequal(missing, 1), " ", isequal(1, missing))
println(isequal(missing, nothing), " ", isequal(1.5, missing))
println(missing < 1, " ", 1 < missing, " ", missing < missing)
println(isless(missing, 1), " ", isless(1, missing), " ", isless(missing, missing))
println(isless(1.5, missing), " ", isless(missing, 1.5))
println(ismissing(missing == 1), " ", (missing == 1) === missing)
println(coalesce(missing, 2), " ", coalesce(1, 2), " ", coalesce(missing, missing, 3))
println(coalesce(missing), " ", coalesce(), " ", coalesce(nothing, 1), " ", coalesce(missing, nothing))
struct P
    v::Int
end
println(P(1) == missing, " ", missing == P(1), " ", isequal(P(1), missing))
println(missing === P(1))
