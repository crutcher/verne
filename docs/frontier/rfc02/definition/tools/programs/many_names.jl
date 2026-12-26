# The names of functions and of methods: `nameof`, and `Method.name`. rc1 cuts the name of a type (`#inner#5` is `inner`), and of a closure with it, but
# leaves a generic function its whole name (`##f#4241`), so that both have to be told apart (datatype.c:23–40, gf.c:5686, method.c:1360–1364).
#
# `@top` is the one of many_define.jl.
macro top(block)
    steps = Any[]
    function step(x)
        x isa LineNumberNode && return
        x isa Expr && x.head in (:toplevel, :block) && return foreach(step, x.args)
        x isa Expr && x.head === :macrocall && (x = macroexpand(__module__, x))
        x isa Expr && x.head in (:toplevel, :block) && return foreach(step, x.args)
        y = Meta.lower(__module__, x)
        y isa Expr && y.head === :toplevel && return foreach(step, y.args)
        y isa Symbol && (y = Meta.lower(__module__, :(Core.getglobal($__module__, $(QuoteNode(y))))))
        push!(steps, :(ccall(:jl_eval_thunk, Any, (Any, Any, Cint), $__module__, $(QuoteNode(y.args[1])), 1)))
    end
    step(block)
    esc(Expr(:block, steps...))
end
# the name of the best method for a call of `f` with these types
called(f, types...) = (ccall(:jl_gf_invoke_lookup, Any, (Any, Any, UInt), Tuple{Core.Typeof(f), types...}, nothing, Base.get_world_counter())::Method).name
grab(f) = f
# a function under a name of `gensym`
macro generated(kept)
    f = gensym(:made)
    esc(:($f(x) = 2x; $kept = $f))
end
# a function whose name is the macro's own, which the expander renames
macro hygienic(kept)
    quote
        helper(x) = 3x
        $(esc(kept)) = helper
    end
end
macro with_closure(x)
    quote
        inside(y) = y + $(esc(x))
        inside
    end
end
var"##old#1"(x) = x
var"#old#2"(x) = x
const OLD = Any[var"##old#1", var"#old#2"]

# ---- gensym
function t001()
    f = Core.define_method(Main, Symbol("##f#4241"))
    (nameof(f), nameof(typeof(f)))
end
function t002()
    f = Core.define_method(Main, gensym(:g))
    String(nameof(f)) == String(typeof(f).name.name)[2:end]
end
function t003()
    @top begin @generated made3; (nameof(made3), called(made3, Int), made3(4)) end
end
function t004()
    @top begin @hygienic made4; (nameof(made4), called(made4, Int), made4(4)) end
end
# names written with a `#`: a function keeps it, a type loses it
function t005()
    @top begin
        var"#a"(x) = 1; var"#b#1"(x) = 1; var"c#1"(x) = 1; var"#"(x) = 1
        (nameof(var"#a"), nameof(var"#b#1"), nameof(var"c#1"), nameof(var"#"), called(var"#a", Int), called(var"#b#1", Int), called(var"c#1", Int), called(var"#", Int))
    end
end
function t006()
    @top begin
        struct var"#S#3" end; struct var"##S#4" end; struct var"S#5" end; (::var"#S#3")(x) = x; (::Type{var"##S#4"})(x) = x
        (nameof(var"#S#3"), nameof(var"##S#4"), nameof(var"S#5"), called(var"#S#3"(), Int), called(var"##S#4", Int))
    end
end
# ---- closures and functions inside functions
function t007()
    @top begin o7(x) = (inner(y) = x + y; inner); i7 = o7(1); (nameof(i7), called(i7, Int), i7(2)) end
end
function t008()
    @top begin o8() = (inner(y) = 2y; inner); i8 = o8(); (nameof(i8), called(i8, Int), i8(2)) end
end
function t009()
    @top begin o9(x::T) where T = (inner(y::S, z::T) where S = (S, T, x); inner); i9 = o9(1); (nameof(i9), called(i9, String, Int), i9("a", 2)) end
end
function t010()
    @top begin a10 = x -> x; b10 = (k -> x -> x + k)(1); (nameof(a10), called(a10, Int), nameof(b10), called(b10, Int), b10(1)) end
end
function t011()
    @top begin d11(k) = grab() do x; x + k end; grab(f, k) = f; e11 = d11(1); (nameof(e11), called(e11, Int), e11(1)) end
end
function t012()
    @top begin w12(k) = @with_closure k; v12 = w12(5); (nameof(v12), called(v12, Int), v12(1)) end
end
# ---- methods of types
function t013()
    @top begin struct P13 end; (::Type{Union{}})(::P13) = 1; Union{P13}(x::Int) = 2; (called(Union{}, P13), called(P13, Int), called(P13)) end
end
function t014()
    @top begin
        abstract type A14 end; struct C14 <: A14 end; struct D14{T} <: A14; x::T end
        (c::C14)(x) = x; (d::D14{T})(x) where T = T; (::Type{T})(x, y) where T<:A14 = T; (a::A14)(x, y, z) = 1; D14{Int}(x, y, z) = 2
        (called(C14(), Int), called(D14(1), Int), called(C14, Int, Int), called(D14(1), Int, Int, Int), called(D14{Int}, Int, Int, Int), called(D14, Int), called(D14{Int}, Int))
    end
end
function t015()
    @top begin
        struct U15{T} end; struct V15 end
        (::Union{U15{Int},U15{String}})(x) = 1; (::Type{<:U15})(x, y) = 2; (::Type{Type{V15}})(x) = 3; (::Union{Type{U15},Type{V15}})(x, y, z) = 4
        (called(U15{Int}(), Int), called(U15, Int, Int), called(Type{V15}, Int), called(V15, Int, Int, Int))
    end
end
# ---- keywords
function t016()
    @top begin
        k16(x; a = 1) = x + a
        (nameof(k16), called(k16, Int), called(Core.kwcall, @NamedTuple{a::Int}, typeof(k16), Int), k16(1; a = 3))
    end
end
function t017()
    @top begin o17(x) = (inner(y; k = 1) = x + y + k; inner); i17 = o17(1); (nameof(i17), called(i17, Int), called(Core.kwcall, @NamedTuple{k::Int}, typeof(i17), Int), i17(1; k = 4)) end
end
function t018()
    @top begin struct S18; x; S18(x; k = 1) = new(x + k) end; (called(S18, Int), called(Core.kwcall, @NamedTuple{k::Int}, Type{S18}, Int), S18(1; k = 5).x) end
end
# the function that has the body of a keyword method: its name has two `#`, and it's a generic function
function t019()
    @top begin k19(x; a = 1) = nameof(var"#self#"); y19(x; a = 1) = 1; (k19(1), k19(1; a = 2), called(k19, Int)) end
end
# ---- of functions that were there before the run
function t020()
    f, g = OLD
    (nameof(f), nameof(g), nameof(typeof(f)), nameof(typeof(g)))
end
function t021()
    @top begin (::typeof(var"##old#1"))(x, y) = x; (nameof(var"##old#1"), called(var"##old#1", Int, Int)) end
end
function t022()
    (nameof(getfield), nameof(typeof(getfield)), nameof(typeof), nameof(Core.apply_type), nameof(typeof(Core.apply_type)), nameof(Core.kwcall))
end
