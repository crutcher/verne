# Julia 1.14.0-rc1 side of the examples in choosing/src/Cases.antt.
# julia -O1 --startup-file=no --threads=1 -C x86-64 test_bounds.jl
using Test

deep(x) = nothing
deep(::Array{Int,C}) where {A,B<:A,C<:B} = (A, B, C)
short(::Array{Any,B}) where {A,B<:A} = (A, B)

@testset "A rank passes through its upper bounds" begin
    @test short(Any[]) === (1, 1)
    @test deep([1]) === (1, 1, 1)
    @test deep(zeros(Int, 2, 1)) === (2, 2, 2)
    @test deep([1.0]) === nothing
end

@testset "Two choices of a variable do not cover the third type" begin
    rows = readlines(joinpath(@__DIR__, "flood-pairs.tsv"))
    for (i, v) in ((273, (1, true, nothing)), (275, (1, true, nothing)),
                   (277, (1, true, 1.0)), (278, (1, true, ())))
        a, b = map(s -> Core.eval(@__MODULE__, Meta.parse(s)), split(rows[i], '\t')[4:5])
        @test a <: b
        @test v isa a
        @test !(v isa b)
    end
end
