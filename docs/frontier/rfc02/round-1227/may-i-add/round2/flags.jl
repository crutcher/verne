# From test/core.jl. Its raw :flags should be 0x036a on these two releases.
struct X41654 <: Ref{X41654} end
@assert isbitstype(X41654)
global FLAGS::UInt16 = getfield(X41654, :flags)
Base.getproperty(::Type{X41654}, s::Symbol) = s === :flags ? FLAGS : getfield(X41654, s)

# Controls follow the two Base bodies without their effect declarations.
bits_control(@nospecialize t) = isa(t, DataType) && (t.flags & 0x0008) == 0x0008
function primitive_control(@nospecialize t)
    t = Base.unwrap_unionall(t)
    isa(t, DataType) || return false
    return (t.flags & 0x0080) == 0x0080
end

# Same expression, four independent sites. Warm each with a different bit pair.
site1() = (X41654.flags, isbitstype(X41654), isprimitivetype(X41654))
site2() = (X41654.flags, isbitstype(X41654), isprimitivetype(X41654))
site3() = (X41654.flags, isbitstype(X41654), isprimitivetype(X41654))
site4() = (X41654.flags, isbitstype(X41654), isprimitivetype(X41654))
control() = (X41654.flags, bits_control(X41654), primitive_control(X41654))

# Introduce the bindings before taking the world counter.
global w::UInt, kept::Any, changed::Any, restored::Any
global one::Any, three::Any, four::Any
w = Base.get_world_counter()
one = site1()
FLAGS = 0x0008
kept = site1()
FLAGS = 0x0080
changed = (site1(), site2(), control())
FLAGS = 0x0000
three = site3()
FLAGS = 0x0088
four = site4()
FLAGS = getfield(X41654, :flags)
restored = (site1(), site2(), site3(), site4(), control())
@assert Base.get_world_counter() == w
println("initial ", (one, changed[2], three, four))
println("kept ", kept, "   changed ", changed, "\nrestored ", restored)
