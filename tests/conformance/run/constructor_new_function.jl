# A function of the program's own under the name of a type of Base's (#2910): `function Int8 end`, or
# `global Int8`, makes the name the program's, and its methods aren't the type's constructors.
println(Int8(4))
function Int8 end
Int8(x::String) = 3
println(Int8("a"), " ", Int8 === Base.Int8, " ", Base.Int8(5))
global Real
Real(x::String) = 4
println(Real("a"), " ", Real === Base.Real)
# A type Verne has no value for, a type Base's source declares, and one of Core's.
function Dict end
Dict(x::Int) = 5
println(Dict(1), " ", Dict)
function ErrorException end
ErrorException(x::Int) = 6
println(ErrorException(1))
function Any end
Any(x) = 7
println(Any(1))
# A struct of the program's with a type's name takes its own constructors.
struct UInt8
    x::Int
end
UInt8(s::String) = UInt8(8)
println(UInt8("a").x, " ", UInt8(9).x)
# A local function hides a type for its block.
let
    UInt16(x) = 10
    println(UInt16(1))
end
println(UInt16(11))
# A name Base gives another value is free.
Inf(x) = 12
println(Inf(1))
nothing(x::Int) = 13
println(nothing(1))
# So is a type's name that Base makes public and doesn't export.
Event(x::Int) = 14
Pairs(x) = 15
println(Event(1), " ", Pairs(1))
# A second `function Int8 end` changes nothing.
function Int8 end
println(Int8("b"))
