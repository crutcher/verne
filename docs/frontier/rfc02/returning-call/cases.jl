@assert VERSION == v"1.14.0-rc1"
# Print facts about rc1 for AnTT. No model answers are read here.
# Each observation records the selected local and the task's whole stack.
mutable struct Trial
    traces::Dict{Int,Any}
    observations::Vector{String}
end

# Keep equality of backtraces within one run. Never export an address.
# 1 and 3 are saved at their throw sites. 2 names a distinct new trace.
function see(t, binding; first=0)
    entries = current_exceptions()
    if first != 0
        @assert entries[end].exception == first
        @assert !isempty(entries[end].backtrace)
        @assert all(bt != entries[end].backtrace for bt in values(t.traces))
        t.traces[first] = entries[end].backtrace
    end
    records = String[]
    for (v, bt) in reverse(entries)
        @assert !isempty(bt)
        tag = findfirst(==(bt), t.traces)
        if isnothing(tag)
            @assert !haskey(t.traces, 2)
            t.traces[2] = bt
            tag = 2
        end
        push!(records, "($v, $tag)")
    end
    stack = isempty(records) ? "[]" : "[ " * join(records, ", ") * " ]"
    push!(t.observations, "($binding, $stack)")
end

@noinline function act(kind, depth)
    depth > 0 && return act(kind, depth - 1)
    if kind == :same
        throw(1)
    elseif kind == :new
        throw(2)
    elseif kind == :again
        rethrow()
    elseif kind == :replace
        rethrow(2)
    else
        error("unknown action")
    end
end

@noinline function helper(t, kind, depth, inside)
    see(t, 0)
    if inside
        try
            act(kind, depth)
        catch inner
            see(t, inner)
        end
    else
        act(kind, depth)
    end
end

@noinline function body(t, kind, depth, inside)
    try
        try
            throw(1)
        catch original
            see(t, original; first=1)
            helper(t, kind, depth, inside)
            see(t, original)
            rethrow()
        end
    catch last
        see(t, last)
    end
    see(t, 0)
end

function trial(kind, depth, inside, nested)
    t = Trial(Dict{Int,Any}(), String[])
    @assert isempty(current_exceptions())
    if nested
        try
            throw(3)
        catch prior
            see(t, prior; first=3)
            body(t, kind, depth, inside)
            see(t, prior)
        end
    else
        body(t, kind, depth, inside)
    end
    see(t, 0)
    @assert isempty(current_exceptions())
    t.observations
end

# The only shared inputs are the choice of operation and three parameters.
# Depth counts extra calls between the helper and the throwing statement.
function emit()
    println("-- Generated with cases.jl. Each log comes from one rc1 run of trial.")
    println("from std.List use [], ◌∷◌")
    println("from std.Bool use false, true")
    println("from std.Path use refl")
    println("from own.Catch use fresh, again, replace")
    println("from own.Cases use Check, trial")
    i = 0
    for (kind, code) in ((:same, "(fresh 1 2)"), (:new, "(fresh 2 2)"),
                         (:again, "again"), (:replace, "(replace 2)")),
            depth in (0, 3), inside in (false, true), nested in (false, true)
        obs = trial(kind, depth, inside, nested)
        i += 1
        println("\npub case$i : Check (trial $code $depth $inside $nested)")
        println("  [ ", join(obs, ", "), " ]")
        println("case$i = (refl, refl)")
    end
end

emit()
