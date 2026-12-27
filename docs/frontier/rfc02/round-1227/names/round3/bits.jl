# Build the type iteratively. Do not print it or specialize code on it.
function check_bits()
    T = Int64
    for n in 1:1000
        T = Tuple{T}
        if n in (10, 100, 999, 1000)
            println(n, " nested tuples, isbitstype = ", isbitstype(T), ", size = ", sizeof(T))
            @assert isbitstype(T) && sizeof(T) == 8
        end
    end
end
check_bits()

struct Wrap{T}
    x::T
end

function parameter(n)
    v = 1
    for i in 1:n
        v = Core.tuple(v)
    end
    w = Wrap(v)
    T = Core.apply_type(Core.TypeEq, w)
    @assert isbitstype(typeof(w)) && sizeof(w) == 8
    @assert Base.type_parameter(T) === w
    println("Wrap around ", n, " tuples accepted by Core.TypeEq")
end
parameter(10)
parameter(998)
parameter(999)
