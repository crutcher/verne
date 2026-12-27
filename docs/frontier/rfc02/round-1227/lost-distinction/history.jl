# A dynamic loop over function pairs can compile both arms before the
# experiment. Make each first observation separately at top level.
include("variables.jl")
const warm, mode = ARGS
@assert warm in ("AA", "AB") && mode in ("call", "inspect", "precompile", "min")

function first_use(f)
    if mode == "inspect"
        only(code_typed(f, ()))
    elseif mode == "precompile"
        @assert precompile(f, ())
    else
        f()
    end
    nothing
end

const clock = Ref{UInt}(0)
clock[] = Base.get_world_counter()
@assert Base.tls_world_age() == clock[]
first_use(warm == "AA" ? t011 : t012)
first_use(warm == "AA" ? t013 : t014)
first_use(warm == "AA" ? t005 : t006)
@assert Base.tls_world_age() == Base.get_world_counter() == clock[]

let expected = mode == "min" ? (true, false) : (warm == "AA", warm == "AA")
    same = (t011(), t012())
    seen = (t013(), t014())
    constrained_pair = (t005(), t006())
    @assert same == seen == constrained_pair == expected
    @assert (t011(), t012()) == same
    @assert (t001(), t002(), t003(), t004()) == (true, false, false, false)
    @assert A == C && A !== C && AV !== BV
    @assert Base.tls_world_age() == Base.get_world_counter() == clock[]
    println(mode, " ", warm, " world ", clock[], " variable, occurrence and constraint each ", same)
end

if mode != "min"
    for f in (t011, t012)
        stmt = only(only(code_typed(f, ())).first.code)
        @assert stmt isa Core.ReturnNode && stmt.val === (warm == "AA")
    end
end
