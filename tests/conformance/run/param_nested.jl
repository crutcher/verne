# A struct with parameters inside another (#1237).
struct A{T}
    x::T
end
println(A(A(3)).x.x)
println(A(1) isa A{Int64}, A(1) isa A, A(1) isa A{Float64})
