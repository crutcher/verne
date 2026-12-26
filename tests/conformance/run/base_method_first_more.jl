# Base's generic `first` of a program's own iterators (#2065): rc1's `first(itr)`, run from the small
# prelude, calls each program's `iterate`, through a method's call too; a tuple's `first` is the builtin's.
abstract type Seq end
struct Count <: Seq
    n::Int
end
Base.iterate(c::Count, s = 1) = s > c.n ? nothing : (s * 10, s + 1)
mutable struct Down
    k::Int
end
Base.iterate(d::Down, s = d.k) = s == 0 ? nothing : (s, s - 1)
println(first(Count(3)))
println(first(Down(4)))
println(first((7, 8)))
f(x) = first(x) + 1
println(f(Count(2)))
