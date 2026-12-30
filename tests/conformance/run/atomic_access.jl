# `@atomic` on a field (#3307): rc2's macro reads and writes through `getproperty` and `setproperty!` with a
# memory order, `:sequentially_consistent` when none is written. A field that isn't atomic takes only
# `:not_atomic`; any other order is rc2's `ConcurrencyViolationError`.
mutable struct P
    x::Int
    y
end

p = P(1, "one")

function show_error(f)
    try
        println(f())
    catch e
        println(e)
    end
end

show_error(() -> @atomic p.x)
show_error(() -> @atomic :monotonic p.x)
show_error(() -> @atomic :release p.x)
show_error(() -> @atomic :sideways p.x)
println(@atomic :not_atomic p.x)
println(@atomic :not_atomic p.y)

show_error(() -> @atomic p.x = 2)
show_error(() -> @atomic :release p.x = 2)
println(@atomic :not_atomic p.x = 3)
println(p.x)
println(@atomic :not_atomic p.y = 4.5)
println(p.y)

# The order as written is evaluated, after the instance and, for a write, the value.
function order()
    println("order")
    :not_atomic
end
function inst()
    println("inst")
    p
end
function val()
    println("val")
    7
end
println(@atomic order() inst().x)
println(@atomic order() inst().x = val())
o = :not_atomic
println(@atomic o p.x)
println(Base.@atomic :not_atomic p.x)

# A value of another type is converted to the field's, as `setproperty!` does.
println(@atomic :not_atomic p.x = 0x09)
println(typeof(p.x))

# A struct that isn't mutable.
struct Q
    x::Int
end
q = Q(5)
show_error(() -> @atomic q.x)
println(@atomic :not_atomic q.x)

function bump(r)
    @atomic :not_atomic r.x = (@atomic :not_atomic r.x) + 1
end
println(bump(p))
