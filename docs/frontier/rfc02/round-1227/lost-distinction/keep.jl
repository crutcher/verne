# Run a private copy in memory. Only the type table gets a different key.
# Use absolute paths so nested includes still resolve to the original files.
let path = abspath(ARGS[1])
    src = read(path, String)
    for file in ("toy.jl", "paths.jl", "setup.jl")
        src = replace(src, "include(\"$file\")" => "include(joinpath(HERE, \"$file\"))")
    end
    walk = raw"""
    # Visit the stored parameters, including those below another binder.
    # A TypeVar's own identity already fixes its bounds on this input.
    function variables!(xs, @nospecialize(t))
        if t isa TypeVar
            push!(xs, t)
        elseif t isa UnionAll
            push!(xs, t.var)
            variables!(xs, t.body)
        elseif t isa DataType
            for p in t.parameters
                variables!(xs, p)
            end
        elseif t isa Union{Union, Core.TypeEq, Core.TypeEgal, Core.TypeofVararg, Tuple}
            for i in 1:nfields(t)
                isdefined(t, i) && variables!(xs, getfield(t, i))
            end
        end
        xs
    end
    """
    for (old, new) in [
        "function ty(@nospecialize(T))" => walk * "\nfunction ty(@nospecialize(T))",
        "haskey(TYPES, T) && return TYPES[T]" =>
            "key = (T, Tuple(variables!(TypeVar[], T)))\n    haskey(TYPES, key) && return TYPES[key]",
        "TYPES[T] = Named" => "TYPES[key] = Named",
    ]
        @assert length(findall(old, src)) == 1
        src = replace(src, old => new)
    end
    Base.include_string(Main, src, path)
end
Export.main("--batch", ARGS[2], ARGS[3])
