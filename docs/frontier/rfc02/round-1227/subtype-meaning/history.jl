# Run once per process. Only the primed run constructs the longer
# spelling before the two subtyping questions and the call.
@assert ARGS == ["plain"] || ARGS == ["primed"]
const Y = Ref{Tuple{Union{Tuple{A,A},A}}} where A
f(::Y) = "found"
f(::Any) = "miss"
if only(ARGS) == "primed"
    Ref{Tuple{Union{Tuple{A,Union{Real,A}},A}} where A}
end
const L = Tuple{Union{Tuple{A,A},A}} where A
const X = Ref{L}
println(only(ARGS), " ", (X <: Y, X <: Y{Any}, f(Base.RefValue{L}()), L == Tuple{Any}))
