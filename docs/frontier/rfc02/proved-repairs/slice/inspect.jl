# Use the pinned build and the RFC 02 exporter, allowing this commit
# through the version gate. Leave the exporter's logic unchanged.
const build = "f749cbccfe3913bcc24a7c57be4dc5479af019fb"
const prior = "6acab23bbf5f354eb7fcb8d50fc973cece02105c"
@assert Base.GIT_VERSION_INFO.commit == build
@assert Int === Int64
println("exporting Julia ", VERSION, " ", build, " and prior slice from ", prior)
let source = joinpath(ENV["DEFINITION"], "tools", "export.jl")
    Base.include_string(Main, replace(read(source, String),
        "include(\"" => "include(\"" * dirname(source) * "/",
        "v\"1.14.0-rc2\")" => "v\"1.14.0-rc2\", VERSION)"), source)
end
using .Export

# Keep the three prior methods together. Their other callees come from
# this build of Base. Keeping line numbers makes the statements traceable.
module Old
using Base: _RangeWrappingInteger, mul_with_overflow, _empty_stop
function getindex end
end
let original = readlines("old.jl")
    wanted = 1157:1199
    Base.include_string(Old, join((i in wanted ? s : "" for (i,s) in enumerate(original)), "\n"), "range.jl")
end

function covered(g)
    isempty(g.left_out) || error(g.left_out)
    rows = Dict(t[1] => (t[2], t[end]) for t in split.(readlines(joinpath(ENV["DEFINITION"], "table.tsv")), '\t'))
    kinds = Dict("builtins" => "builtin", "intrinsics" => "intrinsic", "C functions" => "foreign")
    for (family, names) in Export.lent(g)
        for name in names
            kind, row = rows[name == "===" ? "egal" : name]
            kind == kinds[family] && row != "-" || error(name)
        end
    end
end

function examples()
    m, M = typemin(Int64), typemax(Int64)
    h = Base._check_slice_step
    samples = [(2, 2, 1:2:3), (m, 2, 1:2:3), (m, 2, 1:2:0), (m, 2, 1:2:1),
        (m, 2, m:2:M), (m, -1, 3:-1:1), (m, 2, Base.StepRangeLen(1, 2, 2)),
        (m, 2, Base.StepRangeLen(1, 2, 0)), (m, 2, Base.OneTo(2)), (m, 2, 1:2), (m, 2, 1:0)]
    calls = Any[(h, args) for args in samples]
    for f in (Base._wide_slice_step, Old._wide_slice_step)
        push!(calls, (f, (m, 2)), (f, (3, 2)))
    end
    for f in (getindex, Old.getindex)
        for s in (1:2:1, 1:2:0)
            push!(calls, (f, (1:m:1, s)))
        end
        push!(calls, (f, (m:M:M, 1:2:3)))
    end
    calls
end

# Independent native checks of the witnesses and a grid of signed step pairs.
function check_examples()
    m, M = typemin(Int64), typemax(Int64)
    huge = m:2:M
    @assert length(huge) == m
    @assert (Int128(last(huge)) - m) ÷ 2 + 1 == -Int128(m)
    @assert Base._check_slice_step(m, 2, huge) === nothing
    for s in (1:2:1, 1:2:0)
        r = 1:m:1
        @assert checkbounds(Bool, r, s)
        err = try
            r[s]
        catch ex
            ex
        end
        @assert err isa ArgumentError && err.msg == "step cannot be zero"
        out = Old.getindex(r, s)
        @assert out isa StepRange{Int64,Int128} && step(out) == Int128(m) * 2
        @assert collect(out) == collect(s)
    end
    steps = (m, m+1, -2^62, -2^32, -3, -2, -1, 1, 2, 3, 2^32, 2^62, M-1, M)
    for a in steps, b in steps
        r, s = 1:a:1, 1:b:1
        @assert checkbounds(Bool, r, s)
        out = try
            r[s]
        catch ex
            ex
        end
        if iszero(a*b)
            @assert out isa ArgumentError
        else
            @assert out === (1:(a*b):1)
        end
        old = Old.getindex(r, s)
        @assert step(old) == Int128(a) * b && collect(old) == [1]
    end
    println(length(steps)^2, " nonzero step pairs agreed on the singleton cases")
end

function trace()
    calls = examples()
    ps = [Export.Program(f, () -> Any[args...]) for (f, args) in calls]
    Export.begin_the_world()
    Export.begin_with_the_known()
    for (p, (f, args)) in zip(ps, calls)
        Export.try_out!(p)
        isempty(p.why) && isempty(p.note) || error((p.why, p.note))
        println(f, " ", args, " ", p.steps, " steps ", p.ended)
    end
    h = Base._check_slice_step
    functions = ["guard" => h, "wide" => Base._wide_slice_step, "oldWide" => Old._wide_slice_step,
        "slice" => getindex, "oldSlice" => Old.getindex]
    values = [Export.val(f) for (_, f) in functions]
    g = Export.gather(ps, Any[values...])
    Export.report("slice", g, "")
    covered(g)
    Export.write_file("src/BaseImage.antt", g,
        io -> println(io, "-- Base at ", build, " with prior slice from ", prior, "."),
        function(io)
            for (label, f) in functions
                println(io, "\nabbrev pub ", label, " : ℕ\n", label, " = ", Export.NUMBER[typeof(f).name])
            end
        end)
    pair = (StepRange{Int64,Int64}, StepRange{Int64,Int64})
    for (label, f) in functions
        args = f === h ? (Int64, Int64, StepRange{Int64,Int64}) :
            f === getindex || f === Old.getindex ? pair : (Int64, Int64)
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
