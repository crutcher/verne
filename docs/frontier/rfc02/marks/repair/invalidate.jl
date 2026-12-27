# How much compiled code becomes invalid when a program gives a type of its own a `getproperty`?
#   julia invalidate.jl one|family|other
struct Mine end
abstract type Family end
valid() = (s = Base.IdSet{Core.CodeInstance}(); Base.visit(Core.methodtable) do m
    for mi in Base.specializations(m)
        isdefined(mi, :cache) || continue
        ci = mi.cache
        while true
            ci.max_world == typemax(UInt) && push!(s, ci)
            isdefined(ci, :next) || break
            ci = ci.next
        end
    end end; s)
work() = (sprint(show, MIME("text/plain"), Any[1 "a"; Vector{Int} :b]); sprint(showerror, MethodError(sin, ("a",))); nothing)
valid(); before = valid()
if ARGS[1] == "one"
    @eval Base.getproperty(::Type{Mine}, s::Symbol) = getfield(Mine, s)
elseif ARGS[1] == "family"
    @eval Base.getproperty(T::Type{<:Family}, s::Symbol) = getfield(T, s)
end
gone = [ci for ci in before if ci.max_world != typemax(UInt)]
t = @elapsed Base.invokelatest(work)
native = count(ci -> ci.invoke != C_NULL, gone)
println(ARGS[1], "\tinvalid ", length(gone), " of ", length(before), "\tthe first output takes ", round(t; digits=2), " s")
