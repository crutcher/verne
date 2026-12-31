# `new` wherever an inner constructor can put it: in a branch, a loop, a `try`, a `let`, a tuple and an assignment.
struct Branch
    x
    Branch(t) = if t > 0 new(t) else new(-t) end
end
println(Branch(-1), " ", Branch(2))
struct Loop
    x
    function Loop(t)
        while true
            t > 3 && return new(t)
            t += 1
        end
    end
end
println(Loop(1), " ", Loop(9))
struct Tried
    x::Int
    function Tried(t)
        try
            return new(t)
        catch
            return new(-1)
        end
    end
end
println(Tried(1), " ", Tried(1.5))
struct Let
    x
    Let(t) = let a = t + 1; new(a); end
end
println(Let(1))
struct Pair2
    x
    Pair2(t) = (new(t), new(2t))
end
println(Pair2(1))
# An instance that holds itself.
mutable struct Knot
    x
    self
    function Knot(a)
        s = new(a, nothing)
        s.self = s
        s
    end
end
k = Knot(1)
println(k.self === k, " ", k.self.self.x)
# `new` as an argument's or a local variable's name is just a name.
struct Arg
    x
    Arg(new) = new
end
println(Arg(1))
struct Loc
    x
    Loc(t) = begin new = 3; new + t end
end
println(Loc(1))
