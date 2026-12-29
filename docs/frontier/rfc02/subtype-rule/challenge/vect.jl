# Two copied heads illustrating a missed empty tail after the draw.
none() = :empty
many(::T...) where T = :tail
function test(f, xs)
    try
        f(xs...)
    catch e
        e isa MethodError && e.f === f || rethrow()
        :miss
    end
end
for args in ((),(1,))
    println((args,test(none,args),test(many,args)))
end
