# An inner update must leave the outer splat available to end (#3668).
struct B end
Base.getindex(::B, args...) = 1
Base.setindex!(::B, v, args...) = v
Base.lastindex(::B,d) = (println(d);d)
function f(i)
    a=B(); b=B()
    a[(1,2)...,(b[i]+=end)] += 1
    a[(1,2)...,(b[(i,)...]+=end)] += 1
end
f(1)
