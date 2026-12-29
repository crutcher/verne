using LinearAlgebra
@assert VERSION == v"1.14.0-rc2"

# Distinguish a structural zero from a multiplication by zero.
function probe(x)
    d = Diagonal([1., 2.])
    a = [1. x; 2. 3.]
    stored = d .* a
    shifted = (stored .+ 1)[1,2]
    fused = (d .* a .+ 1)[1,2]
    dense = similar(a) .= d .* a
    compact = copy(d) .= d .* a
    @assert stored isa Diagonal && stored == compact == Diagonal([1., 6.])
    @assert shifted == 1 && iszero(compact[1,2])
    @assert isequal(dense, Matrix(d) .* a)
    @assert isequal(fused, dense[1,2] + 1)
    @assert isnan(fused) == !isfinite(x)
    println(x, " stored shift, fused shift, dense and compact products ",
            (shifted, fused, dense[1,2], compact[1,2]))
end
foreach(probe, (2., -2., Inf, -Inf, NaN))

# Expansion can put a nonzero value where an omitted slot used to be.
for n in 2:6
    m = reshape(collect(1:n^2), n, n)
    d = Diagonal(collect(1:n))
    @assert d .* m == Matrix(d) .* m
    onecell = Diagonal([3])
    row = reshape(collect(11:10+n), 1, n)
    @assert Matrix(onecell) .* m == 3 .* m
    @assert onecell .* m == Diagonal(3 .* diag(m))
    @assert d .* row == Diagonal(11 .* diag(d))
    @assert d .* row != Matrix(d) .* row
end
# A repair should still allow an in-place square to finish.
h = Hermitian(ComplexF64[2 1+2im; 0 3])
expected = Matrix(h) .* Matrix(h)
h .*= h
@assert Matrix(h) == expected
println("Five sizes, two expansion differences per size, in-place square preserved")
