# Which old methods can the array test possibly remove? Look at
# direct fixed slots only, including the callee. Do not descend
# through a Union, a Vararg or a bound.
function simple(s)
    s isa Core.TypeEq || return false
    x = s.T
    x isa DataType && x.name === Vector{Int}.name || return false
    t, n = x.parameters
    t isa DataType && isempty(t.parameters) && n isa Int
end
function slots()
    all_methods = Method[]
    Base.visit(m -> push!(all_methods, m), Core.methodtable)
    rows = String[]
    for m in unique(all_methods)
        for (i, s) in enumerate(Base.unwrap_unionall(m.sig).parameters)
            s isa Core.TypeofVararg && break
            simple(s) || continue
            @assert s.T === Vector{UInt8}
            @assert Core.Typeof(Vector{UInt8}) <: s
            @assert typeintersect(Core.Typeof(Vector{Float64}), s) === Union{}
            push!(rows, string(i-1, '\t', m.sig))
        end
    end
    foreach(println, sort!(rows))
end
slots()
