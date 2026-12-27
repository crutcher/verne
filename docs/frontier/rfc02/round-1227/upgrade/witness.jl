# Run with warm or fresh, then optionally a lot number and one call code.
# Warm calls the same function after each addition. Fresh installs each
# prefix in its own module before making any calls to that function.
VERSION == v"1.14.0-rc2" && Int === Int64 || error("Expected Julia 1.14.0-rc2 on a 64-bit system")
const mode = first(ARGS)
mode in ("warm", "fresh") || error("Use warm or fresh")
const chosen = length(ARGS) > 1 ? parse(Int, ARGS[2]) : nothing
const column = length(ARGS) > 2 ? ARGS[3] : nothing
const codes = ["II", "IS", "SI", "SS", "I", "S", "III", "ISS", "SII", "SSS", "BB", "IB"]
const values = Dict{Char,Any}('I' => 1, 'S' => "s", 'B' => true)
const inputs = [Tuple(values[c] for c in code) for code in codes]
isnothing(chosen) || 0 <= chosen <= 20 || error("No such lot")
isnothing(column) || column in (chosen == 0 ? codes[1:4] : codes) || error("No such call")
const indices = findall(c -> isnothing(column) || c == column, codes)

function answer(f, args)
    try
        return string('m', f(args...))
    catch e
        e isa MethodError && e.f === f && e.args === args || rethrow()
        # Use the same ambiguity test as base/errorshow.jl, in this world.
        n = length(Base.methods_including_ambiguous(f, Base.typesof(args...)))
        n == 0 && return "none"
        n > 1 && return "ambiguous"
        rethrow()
    end
end

# A union method can be covered by two narrower methods and missing
# from methods(f). Count distinct declarations in this isolated module.
function declarations(scope)
    signatures = Any[]
    Base.visit(Core.methodtable) do m
        m.module === scope && m.name === :f && push!(signatures, m.sig)
    end
    return length(unique(signatures))
end

function lot(id, additions)
    isnothing(chosen) || id == chosen || return
    scope = Module()
    for w in eachindex(additions)
        if mode == "fresh"
            scope = Module()
            for i in 1:w
                Core.eval(scope, deepcopy(additions[i]))
            end
        else
            Core.eval(scope, deepcopy(additions[w]))
        end
        f = Core.eval(scope, :f)
        declarations(scope) == w || error("An addition did not create a new method")
        row = [id == 0 && j > 4 ? "-" : Base.invokelatest(answer, f, inputs[j]) for j in indices]
        println(join((id, w, row...), '\t'))
    end
end

println(join(("lot", "world", codes[indices]...), '\t'))
lot(0, [
    :(f(::Int, ::Any) = 0),
    :(f(::Any, ::Int) = 1),
    :(f(::Int, ::Int) = 2),
])
include("lots.jl")
