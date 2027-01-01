# `Pair`'s inner constructor, with `new` given no parameters (#1704).
struct Pr{A, B}
    first::A
    second::B
    function Pr{A, B}(@nospecialize(a), @nospecialize(b)) where {A, B}
        @inline
        return new(a, b)
    end
end
Pr(a, b) = Pr{typeof(a), typeof(b)}(a, b)
println(Pr(1, "x")); println(Pr{Float64,Any}(1, 2))
