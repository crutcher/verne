# A method of a function `import` brought in from Base (#2354, layer 3): `import Base: f` and then
# `f(…) = …` adds the method to Base's `f`, as `Base.f(…) = …` does, so Base's own methods still answer.
struct S end
import Base: length, iterate
length(::S) = 3
println(length(S()), " ", length((1, 2)))
iterate(::S, i = 1) = i > 2 ? nothing : (i, i + 1)
for i in S()
    println(i)
end
