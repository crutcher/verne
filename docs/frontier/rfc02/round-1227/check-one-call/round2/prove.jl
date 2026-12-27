# Keep Julia tags and the actual optimized return. A literal from one run
# is only a proposal. A proof must still cover the declared argument space.
include("picking.jl")
include("../../../definition/tools/export.jl")
include("../passes.jl")
include("guards.jl")
include("power.jl")
const E = Export
const work, antt = ARGS[1:2]
const tickets = parse.(Int, ARGS[3:end])
const singletons = (1,3,8,9,17)

function proposal(t)
    i = t.i
    @assert i in (singletons...,10,12,14,16,19)
    p = E.Program(t.f, () -> copy(t.args))
    E.try_out!(p)
    isempty(p.why) || error(p.why)
    isempty(p.note) && isempty(p.stops_at) && !p.defines && all(isempty, p.wrote) || error(p.note)
    threw, result = p.ended
    !threw && E.plain(result) || error("result must be closed")
    signature = Tuple(t.tt.parameters[2:end])
    i in singletons && @assert all(x isa Type && T === Core.TypeEgal{x} for (x,T) in zip(t.args, signature))
    ir = only(Base.code_ircode(t.f, signature)).first
    stock = length(ir.stmts.stmt) == 1 && only(ir.stmts.stmt) isa Core.ReturnNode
    if !stock
        fn = gensym(:replacement)
        args = [gensym(:arg) for _ in signature]
        f = Core.eval(Main, :($fn($(args...)) = $(QuoteNode(result))))
        ir = only(Base.invokelatest(Base.code_ircode, f, signature)).first
    end
    s = only(straight(ir))
    @assert s isa Core.ReturnNode && (s.val isa QuoteNode ? s.val.value : s.val) === result
    println(i, stock ? " stock " : " synthesized ", p.steps+512, " moves ", s)
    flush(stdout)
    (; i, t, p, ir, fn=E.val(t.f), args=Any[E.val(x) for x in t.args],
       answer=E.val(result), code=Any[E.stmt(s,false)])
end

function write_image(rows, guards)
    gates = [Any[E.stmt(s,false) for s in h.code] for h in guards]
    programs = [r.p for r in rows]
    terms = Any[gates..., (y for r in rows for y in (r.fn,r.args,r.answer,r.code))...]
    if 16 in tickets
        example = E.Program(surface, () -> Any[2])
        E.try_out!(example)
        @assert isempty(example.why) && isempty(example.note) && example.ended == (false,2^30)
        @assert any(m -> m.name == :literal_pow,example.trace.methods)
        spelling = E.val(surface)
        push!(programs,example)
        push!(terms,spelling)
    end
    g = E.gather(programs,terms)
    E.write_file("src/Inputs.antt", g, io -> println(io,"-- Frozen draw on Julia ", VERSION), function (io)
        if 16 in tickets
            println(io,"abbrev pub spelling : Val\nspelling = ",E.whole(spelling))
            println(io,"abbrev pub budget : ℕ\nbudget = ",example.steps+512)
        end
        for (h,gate) in zip(guards,gates)
            E.a_list(io, "pub guard$(h.i)", "S.Stmt", [(E.whole(s), string(i," ",repr(h.code[i]))) for (i,s) in enumerate(gate)])
        end
        for r in rows
            for (name,ty,x) in (("f","Val",r.fn), ("args","List Val",r.args), ("out","Val",r.answer),
                                ("opt","List S.Stmt",r.code), ("n","ℕ",r.p.steps+512))
                println(io,"\nabbrev pub ", name,r.i, " : ",ty,"\n",name,r.i," = ", E.whole(x))
            end
        end
    end)
    println(E.counts(g))
    open("src/Lib.antt","w") do io
        if length(guards) == 3
            for m in ("Widen","Path","Guard","Window","Lead","Hit","Gate","Caller")
                cp(joinpath(@__DIR__,"src",m*".antt"),"src/"*m*".antt")
                println(io,"pub mod ",m)
            end
        end
        for m in ("Inputs","Pair","Compare","Decision")
            println(io,"pub mod ",m)
        end
    end
    open("src/Decision.antt","w") do io
        println(io,"""from Prim.Native.Nat use ℕ
from std.List use [], ◌∷◌
from std.Path use refl
from julia.Rows use int
from own.Compare use Checked""")
        for r in rows
            i = r.i
            println(io,"from own.Inputs use f$i, ", i == 12 ? "" : "args$i, ", "opt$i, n$i, out$i")
        end
        for r in rows
            i = r.i
            name = i in singletons || i == 12 ? "full$i" : "point$i"
            xs = i == 12 ? "[ int x ]" : "args$i"
            println(io,"\npub $name : ",i == 12 ? "(x : ℕ) → " : "", "Checked f$i $xs opt$i n$i 1 out$i")
            println(io,name,i == 12 ? " x" : ""," = (refl, refl, refl)")
        end
    end
end
include("replay.jl")
cd(work)
E.begin_the_world()
E.begin_with_the_known()
rows = map(i -> proposal(Picking.ticket(i)), tickets)
guards = [guard(i) for i in (10,14,110) if (i == 110 ? 10 : i) in tickets]
write_image(rows, guards)
if 16 in tickets
    pow = power_guard(only(r for r in rows if r.i == 16))
    flush(stdout)
end
flush(stdout)
run(`timeout 95 $antt check -j 2 --process-memory 4GiB src`)
Base.invokelatest(foreach,replay,rows)
if !isempty(guards)
    open("src/Corpus.antt","w") do io
        Base.invokelatest(guard_trials,guards,io)
        if haskey(ENV,"NESTED_CALLS")
            Base.invokelatest(other_callers,guards,io,ENV["NESTED_CALLS"])
        end
    end
    open("src/Lib.antt","a") do io
        println(io,"pub mod Corpus")
    end
end
if 16 in tickets
    pair = closures(pow)
    t = Picking.ticket(16)
    for x in (typemin(Int),-999,-1,0,1,2,3,typemax(Int)), p in (-1,0,1,29,30,31,typemax(Int))
        @assert attempt(t,pair,Any[x,p]) == (p == 30)
        p == 30 && @assert surface(x) === Base.invokelatest(pair[1],x,p)
    end
    println("16 synthesized guard agrees across 56 probes")
end
