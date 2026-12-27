# Each type is closed. Only the identity of a binder is shared.
family(x, y, z) = UnionAll(x, UnionAll(y, Tuple{x,y,z}))
const a = TypeVar(:T)
const b = TypeVar(:T)
const c = TypeVar(:T)
module A
    export vx
    const vx = Main.family(Main.a, TypeVar(:T), Main.a)
end
module B
    export vx
    const vx = Main.family(Main.b, TypeVar(:T), Main.b)
end
module C
    export vx
    const vx = Main.family(Main.c, Main.a, Main.a)
end
module AB
    using ..A
    using ..B
end
module BA
    using ..B
    using ..A
end
module BCA
    using ..B
    using ..C
    using ..A
end
module ACB
    using ..A
    using ..C
    using ..B
end

# Read the actual values from each module before testing identity.
@noinline value(m) = Base.inferencebarrier(getglobal(m, :vx))
function compare(x, y, z)
    println("A===B A===C B===C  ", (x === y, x === z, y === z))
    println("first equals last parameter  ",
        map(t -> t.body.body.parameters[1] === t.body.body.parameters[3], (x, y, z)))
    println("AB BA use A's outer variable  ", (getfield(value(AB), :var) === getfield(x, :var),
        getfield(value(BA), :var) === getfield(x, :var)))
    println("AB BA use B's outer variable  ", (getfield(value(AB), :var) === getfield(y, :var),
        getfield(value(BA), :var) === getfield(y, :var)))
    println("BCA ACB defined  ", (isdefined(BCA, :vx), isdefined(ACB, :vx)))
end
println(VERSION)
compare(value(A), value(B), value(C))
