@assert VERSION == v"1.14.0-rc1"
# Use checked Core operations on non-atomic Memory{Any}. Each primitive
# runs on new inputs. The only observation of an exception is its class.
function observe(f)
    try
        x = f()
        x === nothing && return 1
        x === false && return 2
        x === true && return 3
        @assert x isa Int && x in (10, 11, 12, 70, 71)
        return x
    catch e
        e isa BoundsError && return 4
        e isa UndefRefError && return 5
        rethrow()
    end
end

function operate(op, r)
    op == 1 && return Core.memoryrefget(r, :not_atomic, true)
    op == 2 && return Core.memoryref_isassigned(r, :not_atomic, true)
    op == 3 && return Core.memoryrefset!(r, 70, :not_atomic, true)
    op == 4 && return Core.memoryrefunset!(r, :not_atomic, true)
    op == 5 && return Core.memoryrefswap!(r, 71, :not_atomic, true)
    error("unknown operation")
end

function one(n, mask, i, j, op)
    m = Memory{Any}(undef, n)
    c = Memory{Any}(undef, n)
    @assert (m === c) == (n == 0)
    for p in 1:n
        if isodd(mask >> (p - 1))
            m[p] = c[p] = 9 + p
        end
    end
    r = n == 0 ? Core.memoryrefnew(m) : Core.memoryrefnew(m, i, true)
    # Keep a separate observer alive across the operation.
    b = n == 0 ? nothing : Base.wrap(Array, Core.memoryrefnew(m, j, true), 1)
    reply = observe(() -> operate(op, r))
    if n == 0
        s = Core.memoryrefnew(c)
        return (reply, observe(() -> operate(1, r)), observe(() -> operate(2, r)),
                observe(() -> operate(1, s)))
    end
    # Read through a separate header at the chosen base. The unrelated
    # control has the same contents as m did before the operation.
    @assert (b.ref === r) == (i == j)
    return (reply, observe(() -> b[1]), observe(() -> isassigned(b, 1)),
            observe(() -> c[j]))
end

# Derive the expected answer from the original assignment mask. A swap
# writes even when it cannot return the value it replaced.
function predicted(n, mask, i, j, op)
    n == 0 && return (op == 2 ? 2 : 4, 4, 2, 4)
    old(p) = isodd(mask >> (p-1)) ? 9 + p : 5
    assigned(v) = v == 5 ? 2 : 3
    reply = (old(i), assigned(old(i)), 70, 1, old(i))[op]
    next = (old(i), old(i), 70, 5, 71)[op]
    observed = i == j ? next : old(j)
    (reply, observed, assigned(observed), old(j))
end

function check()
    total = watched = 0
    for n in 0:3, mask in 0:(2^n-1), i in 1:max(1,n), j in 1:max(1,n), op in 1:5
        row = one(n, mask, i, j, op)
        @assert row == predicted(n, mask, i, j, op) (n, mask, i, j, op, row)
        watched += row == (5, 71, 3, 5)
        total += 1
    end
    @assert (total, watched) == (455, 17)
    println(total, " rows, ", watched, " aliases observed a write despite UndefRefError")
end
check()
