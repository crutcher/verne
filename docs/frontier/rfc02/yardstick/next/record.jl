# julia record.jl IN OUT : runs the program IN in Main, and writes to OUT every distinct call that its own code makes:
#   call  NAME  ARGTYPES  PROBE  VALUE*      a VALUE is TYPE \x1f LITERAL, or TYPE \x1f if it has no literal
# Its own code is the top level and the methods that it defines. forms.jl uses the second half, for the language's forms.
module Rec
const out = Ref{IO}(); const seen = Set{String}(); const busy = Ref(false)
const skipped = Set([:svec, :_typevar, :_setsuper!, :_structtype, :_abstracttype, :_primitivetype, :_typebody!, :_equiv_typedef, :_defaultctors,
    :declare_const, :declare_global, :_using, :_import, :_import_from, :get_binding_type, :current_scope, :TypeVar, :UnionAll, :Box, :isdefinedglobal,
    :_expr, :ensure_type_params_match!, :eval_import, :eval_using, :_eval_import, :_eval_using, :getglobal, :setglobal!, :_svec_ref, :memorynew])
put(xs...) = (l = join(xs, '\t'); l in seen || (push!(seen, l); println(out[], l)))
esc(s) = replace(s, '\t' => "\\t", '\n' => "\\n", '\x1f' => "")
visible(s::Symbol) = isdefined(Base, s) && (Base.isexported(Base, s) || Base.isexported(Core, s))
modname(m::Module, s::Symbol) = visible(s) && getglobal(Base, s) === getglobal(m, s) ? string(s) : string(m, ".", s)
function tname(T)
    T isa DataType || return first(string(T), 60)
    T <: Function && return "Function"
    T <: Type && return "Type"
    owner = parentmodule(T); b = nameof(T)
    owner === Main && return T <: Exception ? "own exception" : "own type"
    T <: Tuple && return T === Tuple ? "Tuple" : "Tuple{" * join(map(tname, T.parameters), ",") * "}"
    T <: NamedTuple && return "NamedTuple"
    T <: Array && return T.parameters[2] == 1 ? "Vector{" * tname(T.parameters[1]) * "}" : T.parameters[2] == 2 ? "Matrix{" * tname(T.parameters[1]) * "}" : "Array"
    string(b)
end
short(s) = s !== nothing && length(s) <= 300 ? s : nothing
all_(f, xs) = (r = String[]; for x in xs; l = f(x); l === nothing && return nothing; push!(r, l); end; r)
lit(x) = nothing
lit(x::Union{Int64,Bool,UInt8,UInt16,UInt32,UInt64,UInt128,Char,Nothing,Missing}) = repr(x)
lit(x::Union{Int8,Int16,Int32,Int128,Float16}) = string(typeof(x), "(", x, ")")
lit(x::Union{Float64,Float32}) = repr(x)
lit(x::BigInt) = "big(" * string(x) * ")"
lit(x::String) = short(repr(x))
lit(x::Symbol) = Base.isidentifier(x) ? ":" * string(x) : nothing
lit(x::Rational) = string(lit(numerator(x)), "//", lit(denominator(x)))
lit(x::Complex{Int}) = string("(", real(x), " + ", imag(x), "im)")
lit(x::Tuple) = length(x) > 12 ? nothing : (r = all_(lit, x); r === nothing ? nothing : "(" * join(r, ", ") * (length(r) == 1 ? ",)" : ")"))
lit(x::NamedTuple) = (r = all_(lit, values(x)); r === nothing ? nothing : isempty(r) ? "(;)" : "(; " * join((string(k, " = ", v) for (k, v) in zip(keys(x), r)), ", ") * ")")
lit(x::UnitRange{Int}) = string("(", first(x), ":", last(x), ")")
lit(x::StepRange{Int,Int}) = string("(", first(x), ":", step(x), ":", last(x), ")")
lit(x::Pair) = (r = all_(lit, (x.first, x.second)); r === nothing ? nothing : "(" * r[1] * " => " * r[2] * ")")
function lit(x::Vector{T}) where T
    length(x) > 24 && return nothing
    for i in eachindex(x); isassigned(x, i) || return nothing; end
    r = all_(lit, x); t = lit(T); r === nothing && return nothing
    s = "[" * join(r, ", ") * "]"
    !isempty(x) && all(e -> typeof(e) === T, x) ? s : t === nothing ? nothing : t * s
end
function lit(x::Matrix{T}) where T
    (isempty(x) || length(x) > 24 || !all(e -> typeof(e) === T, x)) && return nothing
    r = all_(lit, x); r === nothing && return nothing
    q = reshape(r, size(x)); "[" * join((join(q[i, :], " ") for i in axes(q, 1)), "; ") * "]"
end
lit(x::Dict) = length(x) > 6 ? nothing : isempty(x) ? string(typeof(x), "()") : (r = all_(lit, collect(x)); r === nothing ? nothing : "Dict(" * join(r, ", ") * ")")
lit(x::Set) = length(x) > 8 || isempty(x) ? nothing : (r = lit(collect(x)); r === nothing ? nothing : "Set(" * r * ")")
lit(x::Type) = parentmodule(Base.unwrap_unionall(x) isa DataType ? x : Any) in (Core, Base) && length(string(x)) < 60 && !occursin("Main", string(x)) ? string(x) : nothing
lit(x::Function) = (parentmodule(x) in (Core, Base) && visible(nameof(x))) ? (Base.isoperator(nameof(x)) ? "(" * string(nameof(x)) * ")" : string(nameof(x))) : nothing
lit(x::Module) = x === Base ? "Base" : x === Core ? "Core" : nothing
probe(n, a, k) = nothing
infix(s) = Base.isbinaryoperator(Symbol(s)) && s != ":"
function probe(n::String, a::Vector{String}, k::String)
    A = join(a, ", "); m = length(a)
    n == "getindex" && m >= 1 && return string("(", a[1], ")[", join(a[2:end], ", "), "]")
    n == "setindex!" && m >= 2 && return string("q = ", a[1], "; q[", join(a[3:end], ", "), "] = ", a[2])
    n == "Base.vect" && return "[" * A * "]"
    n == "hcat" && return "[" * join(a, " ") * "]"
    n == "vcat" && return "[" * join(a, "; ") * "]"
    n == "tuple" && return "(" * A * (m == 1 ? ",)" : ")")
    n in ("Colon", "(:)") && return "(" * join(a, ":") * ")"
    n == "iterate" && m == 1 && return "for q in " * a[1] * "; end"
    n == "string" && return string("\"", join(("\$(" * x * ")" for x in a)), "\"")
    n == "getproperty" && m == 2 && startswith(a[2], ":") && return string("(", a[1], ").", a[2][2:end])
    n == "Base.literal_pow" && m == 3 && return string("(", a[2], ")^", "2")
    n == "adjoint" && return "(" * a[1] * ")'"
    infix(n) && m == 2 && isempty(k) && return string(a[1], " ", n, " ", a[2])
    Base.isoperator(Symbol(n)) && return string("(", n, ")(", A, k, ")")
    string(n, "(", A, k, ")")
end
function fname(f)
    f isa Core.IntrinsicFunction && return nothing
    if f isa Function
        m = parentmodule(f); s = nameof(f); (m === Main || startswith(string(s), '#')) && return nothing
        m === Core && s in skipped && return nothing
        n = modname(m, s)
        return startswith(n, "Core.") || occursin("JuliaLowering", n) || occursin("JuliaSyntax", n) ? nothing : n
    elseif f isa Type
        l = lit(f); return l
    end
    nothing
end
function note(f, args, kw)
    n = fname(f); n === nothing && return
    (n == "isa" && args[2] === Any || n == "===" && args[2] === nothing) && return
    length(args) > 14 && return
    if n in ("Base.broadcasted", "Base.Broadcast.broadcasted") || endswith(n, "Broadcast.broadcasted")
        g = args[1]; gn = g isa Function || g isa Type ? fname(g) : nothing; rest = args[2:end]
        ls = Any[lit(x) for x in rest]; ok = !any(isnothing, ls) && gn !== nothing
        p = !ok ? "" : infix(gn) && length(ls) == 2 ? string(ls[1], " .", gn, " ", ls[2]) : string(Base.isoperator(Symbol(gn)) ? "(" * gn * ")" : gn, ".(", join(ls, ", "), ")")
        return put("call", "broadcast " * something(gn, "own function"), join(map(x -> tname(typeof(x)), rest), ","), esc(p), (string(tname(typeof(x)), '\x1f', esc(something(l, ""))) for (x, l) in zip(rest, ls))...)
    end
    endswith(n, "materialize") && return
    ls = Any[lit(x) for x in args]
    kl = Any[lit(v) for v in values(kw)]
    k = isempty(kw) ? "" : "; " * join((string(a, " = ", something(v, "")) for (a, v) in zip(keys(kw), kl)), ", ")
    p = any(isnothing, ls) || any(isnothing, kl) ? "" : probe(n, String[ls...], k)
    put("call", n * (isempty(kw) ? "" : " with keywords"), join(map(x -> tname(typeof(x)), args), ","), esc(p),
        (string(tname(typeof(x)), '\x1f', esc(something(l, ""))) for (x, l) in zip(args, ls))...)
end
flat(x) = x isa Union{Tuple,Array,AbstractRange,NamedTuple,Core.SimpleVector}
function safe(f, args, kw)
    busy[] && return
    busy[] = true
    try Base.invokelatest(note, f, args, kw) catch e; println(stderr, "note: ", first(sprint(showerror, e), 200)) finally busy[] = false end
end
function REC(f, args...)
    if f === Core._apply_iterate
        g = args[2]; all(flat, args[3:end]) && safe(g, Any[x for a in args[3:end] for x in a], (;))
    elseif f === Core.kwcall
        safe(args[2], Any[args[3:end]...], args[1])
    else safe(f, Any[args...], (;)) end
    f(args...)
end
internal(f) = f isa GlobalRef && f.mod in (Core, Base) && f.name in skipped || f isa Core.Builtin && nameof(f) in skipped || f isa GlobalRef && f.mod === Core.Intrinsics
function patch!(ci::Core.CodeInfo)
    for (i, s) in pairs(ci.code); ci.code[i] = patch(s); end
    ci
end
patch(s) = s
patch(s::Core.CodeInfo) = patch!(s)
function patch(s::Expr)
    if s.head === :call && !internal(s.args[1]); return Expr(:call, REC, s.args...)
    elseif s.head === :(=) ; return Expr(:(=), s.args[1], patch(s.args[2]))
    elseif s.head in (:method, :thunk); return Expr(s.head, map(patch, s.args)...) end
    s
end
# ---- the forms of the text
form(n) = put("form", n)
sig(x) = x isa Expr && x.head in (:where, :(::)) ? sig(x.args[1]) : x
plainly(x) = x isa Expr && x.head === :curly && !(x.args[1] in (:Union, :Type, :Tuple)) || x isa Expr && any(plainly, x.args)
function params(c)
    c isa Expr && any(y -> y isa Expr && y.head in (:(::), :kw, :...) && plainly(y), c.args) && form("type with parameters in a signature")
    c isa Expr && c.head in (:call, :tuple) || return
    for a in c.args[(c.head === :call ? 2 : 1):end]
        a isa Expr || continue
        a.head === :parameters && (form("keywords in a definition"); any(k -> k isa Expr && k.head === :..., a.args) && form("keywords collected with ..."))
        a.head === :kw && form("default argument")
        a.head === :... && form("varargs definition")
        a.head === :(::) && length(a.args) == 1 && form("argument without a name")
        a.head === :tuple && form("destructured argument")
    end
end
function walk(x, inside)
    x isa QuoteNode && return
    x isa Expr || return
    h = x.head; a = x.args; into = inside
    if h === :macrocall
        n = a[1] isa GlobalRef ? string(a[1].name) : string(a[1]); n in ("@doc",) || form("macro " * replace(n, "Core." => "", "Base." => ""))
        if n in ("@show", "@assert", "@inbounds", "@inline", "@noinline", "@time", "@test", "@view", "@.", "@simd"); foreach(y -> walk(y, inside), a[3:end]) end
        return
    elseif h === :quote; form("quote"); return
    elseif h === :function || (h === :(=) && sig(a[1]) isa Expr && sig(a[1]).head === :call)
        inside && form("function inside a function"); s = a[1]
        while s isa Expr && s.head in (:where, :(::)); form(s.head === :where ? "method with where" : "declared return type"); s = s.args[1]; end
        params(s); s isa Expr && s.head === :tuple && form("anonymous function")
        s isa Expr && s.head === :call && s.args[1] isa Expr && form(s.args[1].head === :. ? "method added to a module's function" : s.args[1].head === :(::) ? "callable value" : "constructor with parameters")
        length(a) > 1 && walk(a[2], true)
        s isa Expr && foreach(y -> y isa Expr && y.head === :kw && walk(y.args[2], true), s.args); return
    elseif h === :->; form("anonymous function"); params(a[1]); walk(a[2], true); return
    elseif h === :do; form("do block"); foreach(y -> walk(y, true), a); return
    elseif h === :struct
        form(a[1] ? "mutable struct" : "struct"); n = a[2]; n isa Expr && n.head === :<: && (form("struct with a supertype"); n = n.args[1])
        n isa Expr && n.head === :curly && form("struct with parameters"); 
        for f in a[3].args; f isa Expr && f.head in (:function, :(=)) && form("inner constructor"); f isa Expr && f.head === :const && form("const field"); f isa Expr && f.head === :(::) && plainly(f.args[end]) && form("field of a type with parameters"); f isa Expr && !(f.head in (:(::), :const)) && walk(f, false); end; return
    elseif h === :call
        any(y -> y isa Expr && y.head in (:parameters, :kw), a) && form("keywords in a call"); any(y -> y isa Expr && y.head === :..., a) && form("splat in a call")
    elseif h === :.; length(a) == 2 && a[2] isa Expr && a[2].head === :tuple && form("dot call")
    elseif h === :generator || h === :filter || h === :flatten || h === :comprehension || h === :typed_comprehension
        form(Dict(:generator => "generator", :filter => "comprehension with if", :flatten => "comprehension with two for", :comprehension => "comprehension", :typed_comprehension => "typed comprehension")[h]); into = true
        h === :generator && length(a) > 2 && form("comprehension over a grid")
    elseif h === :(=) && a[1] isa Expr
        l = a[1].head; l === :tuple && form(any(y -> y isa Expr && y.head === :parameters, a[1].args) ? "destructuring by name" : "destructuring"); l === :ref && form("assignment to an index"); l === :. && form("assignment to a field"); l === :(::) && form("typed variable")
        l === :curly && form("type alias with parameters")
    elseif h in (:for, :while); form(string(h)); h === :for && a[1] isa Expr && a[1].head === :block && form("for with two loops"); into = inside
    elseif h === :try; form("try"); length(a) >= 4 && a[4] !== false && form("finally"); length(a) >= 5 && form("else of try")
    elseif h === :string; form("string interpolation")
    elseif h === :vcat && any(y -> y isa Expr && y.head === :row, a); form("matrix literal")
    elseif h === :hcat; form("matrix literal")
    elseif h in (:ncat, :nrow); form("array literal with ;;")
    elseif h in (:typed_vcat, :typed_hcat, :typed_ncat); form("typed matrix literal")
    elseif h === :ref; any(y -> (y === :end || y === :begin), a) && form("end in an index"); a[1] isa Symbol && length(a) >= 1 && nothing
    elseif h === :curly && x.args[1] in (:Union, :Type, :Tuple)
    elseif h === :curly; form("type with parameters as a value"); any(y -> y isa Expr && y.head === :<: && length(y.args) == 1, a) && form("Vector{<:T}")
    elseif h === :module; form("module"); foreach(y -> walk(y, false), a[3].args); return
    elseif h in (:using, :import); form(string(h) * " " * string((y = a[1]; y isa Expr && y.head === :(:) ? y.args[1].args[1] : y isa Expr ? y.args[1] : y))); return
    elseif h === :macro; form("macro definition"); return
    elseif h in (:const, :global, :local, :let, :abstract, :primitive, :export, :public, :symbolicgoto, :comparison, :where); form(get(Dict(:abstract => "abstract type", :primitive => "primitive type", :symbolicgoto => "goto", :comparison => "chained comparison", :where => "where in an expression"), h, string(h)))
    elseif h isa Symbol && endswith(string(h), "=") && length(string(h)) > 1 && !(h in (:(==), :(<=), :(>=), :(!=)))
        form(startswith(string(h), ".") ? "dotted assignment" : "updating assignment"); a[1] isa Expr && a[1].head === :ref && form("updating assignment to an index")
    elseif h === :. ; nothing
    end
    foreach(y -> walk(y, into), a)
end
end
if abspath(PROGRAM_FILE) == @__FILE__
let IN = ARGS[1], OUT = ARGS[2]
    Rec.out[] = open(OUT, "w")
    text = read(IN, String)
    top = Meta.parseall(text; filename = IN)
    done = "ran"
    todo = Any[top.args...]
    while !isempty(todo)
        ex = popfirst!(todo)
        ex isa LineNumberNode && continue
        ex isa Expr && ex.head === :toplevel && (prepend!(todo, ex.args); continue)
        ex isa Expr && ex.head in (:error, :incomplete) && (done = "syntax error"; break)
        try
            low = Meta.lower(Main, ex)
            if low isa Expr && low.head === :thunk
                Core.eval(Main, Expr(:thunk, Rec.patch!(low.args[1])))
            elseif low isa Expr && low.head in (:error, :incomplete); done = "lowering error"; break
            else Core.eval(Main, low) end
        catch e
            done = "threw " * string(typeof(e)) * ": " * first(sprint(showerror, e), 120); break
        end
    end
    println(Rec.out[], "end\t", replace(done, '\n' => ' ', '\t' => ' ')); close(Rec.out[])
end
end
