# A supertype with unbound parameters: rc1's jl_check_valid_supertype names its body (#3249).
struct R <: Ref
    x::Int
end
