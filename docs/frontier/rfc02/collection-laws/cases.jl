# Observe what the operation consumes and what it leaves in an error.
@assert VERSION in (v"1.14.0-rc1",v"1.14.0-rc2")
println("Julia ",VERSION)
struct Flip
    x
end
Flip(f::Flip) = f.x
for xs in ([Flip(1)], Any[1,Flip(2)])
    plain = map(x -> Flip(x), xs)
    failure = try
        map(Flip,xs)
    catch e
        e isa TypeError || rethrow()
        e
    end
    @assert failure isa TypeError && failure.got == plain
    println("map: ", plain," vs ",typeof(failure), " contents ", failure isa TypeError ? failure.got : failure)
end

struct Absent end
Base.ismissing(::Absent) = true
for T in (Union{Absent,Int},Union{Missing,Absent,Int})
    s = skipmissing(T[Absent(),1])
    @assert collect(s) == [1] && foldl(+,s) == 1
    out = try
        sum(s)
    catch e
        e isa MethodError || rethrow()
        :method_error
    end
    @assert out == (Missing <: T ? 1 : :method_error)
    println("sum with Missing admitted ",Missing <: T,": ",out)
end

# A scalar, a zero-dimensional array, a nested one and a vector.
for (a,expected) in zip((3,fill(3),fill(fill(3)),[3]),(:bounds,:bounds,(),(1,)))
    observed = try
        size(stack(a))
    catch e
        e isa BoundsError || rethrow()
        :bounds
    end
    @assert observed == expected
    println("stack of ",typeof(a)," gives ",observed)
end

# The vector uses equality. The set uses isequal.
for (x,y) in ((1.0,1.0),(-0.0,0.0),(NaN,NaN))
    probe(s) = (findall(in(s),[x]),findall(t -> t in s,[x]))
    @assert probe([y]) == (findall(t -> isequal(t,y),[x]),findall(t -> t == y,[x]))
    @assert probe(Set([y]))[1] == probe(Set([y]))[2]
    println((x,y), " vector ",probe([y])," set ",probe(Set([y])))
end
