# The tuple examples in Cases.antt, on Julia 1.14.0-rc1.
using Test

@testset "Whole element or one tuple slot" begin
    rows = readlines(joinpath(@__DIR__, "../definition/tools/flood-pairs.tsv"))
    for i in (107, 108)
        left, right = map(s -> Core.eval(@__MODULE__, Meta.parse(s)), split(rows[i], '\t')[4:5])
        @test !(left <: right)
        @test (1, (true,)) isa left
        @test !((1, (true,)) isa right)
        @test Tuple{Vararg{Union{Int,Tuple{Int}}}} <: right
    end
end

@testset "One slot pins the element type at either rank" begin
    same = Tuple{Vararg{Union{AbstractArray{T,1},AbstractArray{T,2}}}} where T
    @test Tuple{Vararg{Union{AbstractArray{Int,1},AbstractArray{Int,2}}}} <: same
    @test !(Tuple{Vararg{Union{AbstractArray{Int,1},AbstractArray{Bool,2}}}} <: same)
end

@testset "A shared variable in different slots" begin
    either = Tuple{Vararg{Union{Tuple{T,Any},Tuple{Any,T}}}} where T
    points = ((1, true), (true, nothing), (nothing, 1))
    @test all((x, y) isa either for x in points, y in points)
    @test !(points isa either)
end
