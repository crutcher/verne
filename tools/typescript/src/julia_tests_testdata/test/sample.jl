# A test file in the shape of Julia's own, for julia_tests.test.ts.
using Random

double(x) = 2x
unused(x) = x

@testset "literals" begin
    @test 1 + 1 == 2
    @test_throws DivideError div(1, 0)
end

@testset "setup" begin
    a = 3
    b = 4
    v = [1]
    push!(v, a)
    @test a + 1 == b
    @test double(a) == 6
    @test length(v) == 2
end

@testset "loops" for T in (Int8, Int16)
    @test T(1) + T(1) == 2
end

for x in (1, 2)
    x == 2 && continue
    @test x == 1
end

let y = @inferred(identity(2))
    @test @inferred(double(y)) == 4
end

if true
    @test 1 < 2
else
    @test 1 > 2
end

@test 0.1 + 0.2 ≈ 0.3 atol=1e-12
@test 1 == 2 broken=true
@test randstring() isa String

function check(x)
    @test x > 0
end

@test !(1 == 2)
@test 1 < 2 <= 3
@test isequal(1, 1.0)
@test Int <: Integer
@test iseven(2)

if false
    @test 1 == 2
elseif 1 > 2
    @test 2 == 3
else
    @test 3 == 3
end

struct P
    x::Int
end
Base.isless(a::P, b::P) = isless(a.x, b.x)
io = IOBuffer()
write(io, "a")
@test min(P(1), P(2)) == P(1)
@test String(take!(io)) == "a"
for c in (pi, length(randstring(4)))
    @test c > 3
end
setprecision(53) do
    s = 2
    @test s + 1 == 3
end
foreach((1, 2)) do k
    @test k > 0
end
function helper(x)
    y = x + 1
    @test y > x
    @test_throws DomainError sqrt(-@inferred(float(x)))
end
helper(2)

# A test inside a module that reads Test as `..Test`, as test/syntax.jl's `module ImplicitCurlies`.
module Inner
    using ..Test
    @test !@isdefined(nowhere_defined)
end
@test nameof(Inner) === :Inner

# A @test_throws's result read by a later test, as test/math.jl's `ex.value.msg`.
@testset "bound" begin
    m = 3
    ex = @test_throws DomainError sqrt(-m)
    @test ex.value isa DomainError
end
# A name an `if` assigns in a branch, read after it (test/math.jl's `my_eq`); one `eval(Meta.parse(…))` defines.
m_flag = true
if m_flag
    my_eq = (==)
else
    my_eq = isapprox
end
@test my_eq(1, 1)
eval(Meta.parse("""function parsed_fn(x)
    return x + 1
end""", filename = "p"))
@test parsed_fn(1) == 2
# A frame that binds `repr` hides Base's: the program prints with `Base.repr`.
let repr = sprint(show, 1)
    @test repr == "1"
end
# A call made for its effect with a `do` block, or with a function as `->` first, changes its first other argument.
d1 = Dict{Symbol,Int}()
get!(d1, :k) do
    1
end
@test d1[:k] == 1
d2 = Dict{Symbol,Int}()
get!(() -> 2, d2, :k)
@test d2[:k] == 2
# A macro from a package is a name from outside: of the `using` lines, only its package's comes with it.
using Printf
@test @sprintf("%d", 1) == "1"
# 1.14's `typegroup … end` defines each of its structs.
typegroup
    struct TGA
        b::Union{Nothing,TGB}
    end
    struct TGB
        a::TGA
    end
end
@test TGB(TGA(nothing)).a.b === nothing
# The code a macro writes calls what it quotes: the function comes with the macro.
quoted_helper(x) = x + 1
macro callsquoted(x)
    Expr(:call, :quoted_helper, esc(x))
end
@test @callsquoted(1) == 2
