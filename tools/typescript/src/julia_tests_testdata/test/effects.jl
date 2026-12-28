# A test file whose @test_throws need the changes earlier tests and statements make (#3135), as
# test/sets.jl, test/read.jl, test/reflection.jl and test/rebinding.jl need them.
@testset "pop" begin
    s = Set([1, 2])
    @test pop!(s, 1) == 1
    @test_throws KeyError pop!(s, 1)
end

@testset "stream" begin
    io = IOBuffer("a")
    @test read(io, UInt8) == 0x61
    @test_throws EOFError read(io, UInt8)
end

function helper_reads(io)
    @test read(io, UInt8) == 0x61
    @test_throws EOFError read(io, UInt8)
end
helper_reads(IOBuffer("a"))

g(x) = 1
g(x::Int) = 2
m = which(g, (Int,))
Base.delete_method(m)
h(x) = 3
m = which(h, (Any,))
Base.delete_method(m)
@test_throws MethodError h(1)

const gone = 1
read_gone() = gone
Base.delete_binding(@__MODULE__, :gone)
@test_throws UndefVarError read_gone()
