# A struct with two parameters and an inner constructor written as `Pair`'s is (#1237).
struct Duo{A, B}
    first::A
    second::B
    function Duo{A, B}(@nospecialize(a), @nospecialize(b)) where {A, B}
        new(a, b)
    end
end
Duo(a, b) = Duo{typeof(a), typeof(b)}(a, b)
d = Duo(1, 2.5)
println(d); println(d.first + d.second); println(Duo{Float64, Int}(1, 2.0))
swap(d::Duo) = Duo(d.second, d.first)
println(swap(d))
