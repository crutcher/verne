# The conversion has a visible effect even when the array is discarded.
struct Reading
    value::Int
end
const LAST = Ref(0)
Base.convert(::Type{Int}, x::Reading) = (LAST[] = x.value; x.value)
function discarded(n)
    LAST[] = 0
    Int[Reading(n)]
    LAST[]
end

polynomial(x, y) = x*x + 2*y
caught(n) = try
    typeintersect(Base.inferencebarrier(n), Int)
    1
catch
    0
end

const probes = [(polynomial, (7, 9)), (caught, (17,))]

# All three array constructions call exactly the same conversion.
function three(x, y, z)
    LAST[] = 0
    Int[Reading(x)]
    Int[Reading(y)]
    result = LAST[]
    Int[Reading(z)]
    result
end

const jobs = [(discarded, (17,)), (three, (11, 22, 33))]
