# Share the exporter's setup, exact prior method definitions, coverage
# checks and native examples with the companion slice proofs.
let source = joinpath(@__DIR__, "..", "slice", "inspect.jl")
    setup = first(split(read(source, String), "\nfunction trace()"))
    Base.include_string(Main, setup, source)
end

module Patched
using Base: _RangeWrappingInteger, _wide_slice_step, _wide_slice, _check_slice_step, _empty_stop
function getindex end
end
let patched = readlines("patched.jl")
    body = join((i in 1195:1227 ? s : "" for (i,s) in enumerate(patched)), "\n")
    Base.include_string(Patched, body, "range.jl")
end

function check_patch()
    m, M = typemin(Int64), typemax(Int64)
    steps = (m, m+1, -2^62, -2^32, -3, -2, -1, 1, 2, 3, 2^32, 2^62, M-1, M)
    starts = (m, m+1, -1, 0, 1, M-1, M)
    preserved = 0
    for x in starts, a in steps, b in steps, vacant in (false, true)
        r, s = x:a:x, 1:b:(vacant ? (b > 0 ? 0 : 2) : 1)
        @assert checkbounds(Bool, r, s)
        current = try
            r[s]
        catch ex
            ex
        end
        out = Patched.getindex(r, s)
        @assert out isa StepRange{Int64,Int64} && first(out) == x
        @assert isempty(out) == vacant && (vacant || last(out) == x)
        if current isa Exception
            @assert current isa Union{ArgumentError,OverflowError}
            @assert step(out) == (x < 0 ? -1 : 1)
        else
            @assert out === current
            preserved += 1
        end
    end
    println(preserved, " successful results preserved in ", 2 * length(starts) * length(steps)^2, " grid cases")

    # Even an out-of-bounds first index participates in the start calculation.
    empties = 0
    for y in starts, a in steps, u in starts, b in steps
        u == (b > 0 ? m : M) && continue
        r, s = y:a:y, u:b:(u - sign(b))
        @assert isempty(s) && checkbounds(Bool, r, s)
        x = y + (u - 1) * a
        d = a * b
        if iszero(d) || (d > 0 ? x == m : x == M)
            d = x < 0 ? -1 : 1
        end
        out = Patched.getindex(r, s)
        @assert out isa StepRange{Int64,Int64} && isempty(out)
        @assert (first(out), step(out), last(out)) == (x, d, x - sign(d))
        empties += 1
    end
    println(empties, " empty selectors with varying starts agreed")
    # A bad index must take priority even if the step product would overflow.
    rejected = 0
    for r in (m:m:m, 0:M:0, 1:1:1, M:2:M), b in steps, u in starts
        u == 1 && continue
        s = u:b:u
        @assert !checkbounds(Bool, r, s)
        err = try
            Patched.getindex(r, s)
        catch ex
            ex
        end
        @assert err isa BoundsError && err.a === r && err.i === (s,)
        rejected += 1
    end
    println(rejected, " bad indices gave the original receiver and selector in BoundsError")
    for (a, b) in ((m, 2), (m, -2), (2^62, 4), (2^62, -4))
        r, s = 1:a:1, 1:b:(b > 0 ? 0 : 2)
        @assert checkbounds(Bool, r, s)
        out = Patched.getindex(r, s)
        @assert out isa StepRange{Int64,Int64} && isempty(out) && step(out) == 1
    end
    for (r, s) in ((m:2:m, 1:m:2), (M:-2:M, 1:m:2))
        @assert checkbounds(Bool, r, s)
        out = Patched.getindex(r, s)
        @assert out isa StepRange{Int64,Int64} && isempty(out)
        @assert first(out) == first(r) && step(out) == sign(first(r))
        @assert isempty(Old.getindex(r, s))
    end
    # Wrapped nonzero steps can still give the wrong sign at an endpoint.
    for (r, s) in ((m:M:m, 1:-2:2), (M:M:M, 1:2:0))
        @assert checkbounds(Bool, r, s) && isempty(Old.getindex(r, s))
        out = Patched.getindex(r, s)
        @assert out isa StepRange{Int64,Int64} && isempty(out)
        @assert first(out) == first(r) && step(out) == sign(first(r))
        err = try
            r[s]
        catch ex
            ex
        end
        @assert err isa OverflowError
    end
    err = try
        Patched.getindex(m:M:M, 1:2:3)
    catch ex
        ex
    end
    @assert err isa OverflowError
    println("Eight empty selectors and a two-element overflow agreed")
end

function trace()
    calls = examples()
    m, M = typemin(Int64), typemax(Int64)
    fixed = Patched.getindex
    push!(calls, (fixed, (13:2:13, 0:1:2)), (fixed, (1:2:1, 0:2:0)))
    for args in ((1:m:1, 1:2:1), (1:2:1, 1:3:1), (1:m:1, 1:2:0), (1:m:1, 1:-2:2),
                 (1:2^62:1, 1:4:0), (1:2^62:1, 1:-4:2), (m:2:m, 1:m:2), (M:-2:M, 1:m:2), (m:M:M, 1:2:3))
        push!(calls, (fixed, args))
    end
    for args in ((m:M:m, 1:-2:2), (M:M:M, 1:2:0))
        push!(calls, (getindex, args), (fixed, args))
    end
    for args in ((m, -1), (M, 1), (m, 1), (M, -1))
        push!(calls, (Base._empty_stop, args))
    end
    ps = [Export.Program(f, () -> Any[args...]) for (f, args) in calls]
    Export.begin_the_world()
    Export.begin_with_the_known()
    for (p, (f, args)) in zip(ps, calls)
        Export.try_out!(p)
        isempty(p.why) && isempty(p.note) || error((p.why, p.note))
        println(nameof(parentmodule(f)), ".", f, " ", args, " ", p.steps, " steps ", p.ended)
    end
    h = Base._check_slice_step
    functions = ["guard" => h, "wide" => Base._wide_slice_step, "oldWide" => Old._wide_slice_step,
        "slice" => getindex, "oldSlice" => Old.getindex, "patched" => fixed, "emptyStop" => Base._empty_stop]
    values = [Export.val(f) for (_, f) in functions]
    g = Export.gather(ps, Any[values...])
    Export.report("singleton", g, "")
    covered(g)
    Export.write_file("src/BaseImage.antt", g,
        io -> println(io, "-- Base at ", build, " with prior slice from ", prior, " and a local candidate."),
        function(io)
            for (label, f) in functions
                println(io, "\nabbrev pub ", label, " : ℕ\n", label, " = ", Export.NUMBER[typeof(f).name])
            end
        end)
    pair = (StepRange{Int64,Int64}, StepRange{Int64,Int64})
    for (label, f) in functions
        args = f === h ? (Int64, Int64, StepRange{Int64,Int64}) :
            f === getindex || f === Old.getindex || f === fixed ? pair : (Int64, Int64)
        method = which(f, args)
        r = Export.ran(method)
        println(label, " ", Export.NUMBER[typeof(f).name], " ", method, " ", length(r.code))
        open(label * ".stmt", "w") do io
            foreach(s -> println(io, Export.whole(s)), r.code)
        end
    end
end
trace()
check_examples()
check_patch()

# Same values as 1:2:1, but a different selector representation.
let r = 1:typemin(Int64):1, s = Base.StepRangeLen(1, 2, 1)
    @assert collect(s) == [1] && checkbounds(Bool, r, s)
    @assert collect(Old.getindex(r, s)) == [1]
    for f in (getindex, Patched.getindex)
        err = try
            f(r, s)
        catch ex
            ex
        end
        @assert err isa ArgumentError && err.msg == "step cannot be zero"
    end
    # A zero selector step can also encode repeated indices.
    repeated = Base.StepRangeLen(1, 0, 2)
    @assert checkbounds(Bool, r, repeated) && collect(repeated) == [1, 1]
    println("StepRangeLen remains outside the patch")
end
