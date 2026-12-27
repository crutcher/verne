# Translate just the answers to independently specified questions into AnTT
# goals. No exporter, trace, parser for the image, or execution of the probes.
module Reflect
VERSION == v"1.14.0-rc1" || error("expected Julia 1.14.0-rc1")

const homes = (Core, Base, Main)
const names = Dict("Bool" => Bool, "Int64" => Int64)
home(m) = something(findfirst(==(m), homes)) - 1
tag(t) = t === Bool ? 12 : t === Int64 ? 16 : error("non-scalar type")
list(xs) = isempty(xs) ? "[]" : "[ " * join(xs, ", ") * " ]"
text(s) = list(Int.(codeunits(String(s))))
key(m, n) = "(index im $(home(m)) $(text(n)))"
const globals = GlobalRef[]
constant(w, g) = begin
    Base.invoke_in_world(w, isconst, g.mod, g.name) || error("variable: $g")
    Base.invoke_in_world(w, getglobal, g.mod, g.name)
end

function operand(x)
    x isa Core.SlotNumber && return "slot $(x.id)"
    x isa Core.SSAValue && return "ssa $(x.id)"
    if x isa GlobalRef
        push!(globals, x)
        return "global $(home(x.mod)) $(text(x.name))"
    end
    x isa Bool && return "lit (bits K.Bool $(Int(x)))"
    x isa Int64 && return "lit (bits K.Int64 $(reinterpret(UInt64, x)))"
    error("unsupported operand: $x")
end

function rhs(x)
    Meta.isexpr(x, :call) && return "call $(list(map(operand, x.args)))"
    "arg ($(operand(x)))"
end

function statement(x)
    x isa Core.GotoNode && return "goto $(x.label)"
    x isa Core.GotoIfNot && return "gotoifnot ($(operand(x.cond))) $(x.dest)"
    x isa Core.ReturnNode && return "return ($(operand(x.val)))"
    if Meta.isexpr(x, :(=), 2) && x.args[1] isa Core.SlotNumber
        return "assign $(x.args[1].id) ($(rhs(x.args[2])))"
    end
    "eval ($(rhs(x)))"
end

# Every global in every checked body has to resolve to the right constant.
# A function's own module anchors its number, also for imported functions.
function binding(w, g, i)
    f = constant(w, g)
    val = if f === Base.add_int || f === Base.flipsign_int
        "bits K.IntrinsicFunction $(reinterpret(UInt32, f))"
    else
        f isa Function && !(f isa Core.Builtin) && Base.issingletontype(typeof(f)) ||
            error("unsupported binding: $g")
        origin = GlobalRef(parentmodule(f), nameof(f))
        constant(w, origin) === f || error("not its own binding")
        origin in globals || push!(globals, origin)
        k = key(origin.mod, origin.name)
        println("""
        pub declaration$i : nth im.defs.types $k ≡ some (record {
          name = $(text(typeof(f).name.name)); home = $(home(typeof(f).name.module)); params = [];
          super = some K.Function; fields = []; types = []; consts = []; atomics = [];
          kind = plain 0; builtin = none })
        declaration$i = refl
        """)
        "singleton $k"
    end
    println("""
    pub binding$i : resolve PASSED_ON im.defs.events $(home(g.mod)) $(text(g.name)) ≡
      it_is (constant (some ($val)))
    binding$i = refl
    """)
end

function ticket(w, spec, i)
    head, tail = split(spec, ':'; limit=2)
    mod, n = split(head, '.'; limit=2)
    g = GlobalRef(only(m for m in homes if String(nameof(m)) == mod), Symbol(n))
    push!(globals, g)
    f = constant(w, g)
    ts = isempty(tail) ? Type[] : [names[t] for t in split(tail, ',')]
    mm = Base._which(Tuple{typeof(f), ts...}; world=w, raise=false)
    isnothing(mm) && error("no unique winner: $spec")
    m = mm.method
    (!m.isva && !isdefined(m, :generator)) || error("unsupported method")
    code = Base.uncompressed_ir(m)
    statics = ["S.typ (S.named $(tag(t)) S.empty)" for t in mm.sparams]
    ks = list([key(g.mod, g.name); string.(tag.(ts))])
    ir = list(map(statement, code.code))
    println("""
    abbrev pub t$i : Ticket im
    t$i = record {
      key = $ks;
      expected = record {
        home = $(home(m.module)); name = $(text(m.name)); nargs = $(Int(m.nargs));
        slots = $(list(map(text, code.slotnames)));
        code = $ir;
        statics = $(list(statics)); parameters = $(length(statics)) };
      checked = refl }
    """)
    println(stderr, spec, " -> ", m.name, " at ", basename(String(m.file)), ":", m.line,
            ", ", length(code.code), " statements, statics ", mm.sparams)
end

function generate(image, queries)
    occursin(r"^[A-Za-z][A-Za-z0-9]*$", image) || error("bad module")
    w = Base.get_world_counter()
    println(stderr, image, " at Julia world ", w)
    println("""
    from std.List use List, [], ◌∷◌
    from std.Option use none, some
    from std.Path use refl, ◌≡◌
    use julia.State as S
    from julia.State use bits, plain, constant, eval, arg, global, slot, ssa, lit, call, goto, gotoifnot, assign, return
    from julia.Globals use resolve, PASSED_ON, it_is
    from julia.Lists use nth
    use julia.Known as K
    use own.$image as Source
    from own.Gate use Ticket, index, singleton, scalar

    abbrev pub im : S.Image
    im = Source.image
    """)
    for (k, t) in ((tag(Bool), Bool), (tag(Int64), Int64), (36, typeof(Base.add_int)))
        println("""
        pub scalar$k : scalar im $k ≡ some ($(text(t.name.name)), $(home(t.name.module)), $(8 * sizeof(t)))
        scalar$k = refl
        """)
    end
    for (i, spec) in enumerate(queries)
        ticket(w, spec, i)
    end
    unique!(globals)
    for (i, g) in enumerate(globals)
        binding(w, g, i)
    end
    println("abbrev pub rows : List (Ticket im)\nrows = ", list(["t$i" for i in eachindex(queries)]))
    w == Base.get_world_counter() || error("world changed during reflection")
end

end

Base.include_string(Main, read(ARGS[1], String), basename(ARGS[1]))
Reflect.generate(ARGS[2], ARGS[3:end])
