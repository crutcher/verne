# What Julia 1.14.0-rc1 lowers for the ten functions and for everything they reach, as an AnTT term.
# Run: julia -O1 --startup-file=no export.jl OUT.antt
# The run on SAMPLES finds which methods, types and globals are reached. A method that no sample reaches is missing from
# the image, and then the kernel gets stuck there: that can make a proof fail and can't make a false one pass.
include("KBoot.jl")
# PATCH=FILE evaluates the methods in FILE into Base first. The image is then of rc1 with these methods in place of its own.
const PATCH=get(ENV,"PATCH","")
# A session of rc1 lowers with JuliaLowering, but the build of rc1 lowered Base with its old front end, and the code differs a little.
# So the old one does it here: with rc1's own text as PATCH, the image is the same as without PATCH (`patched/run.ts same`).
if PATCH!=""
    let l=Core._lower
        Core._setlowerer!(Base.fl_lower)
        Base.fl_toplevel_eval(Base,Base.fl_parse(read(PATCH,String),basename(PATCH),1,0,:all,Base.FLISP_EDITION)[1])
        Core._setlowerer!(l)
    end
end
const E=Int[0,1,-1,2,-2,3,-3,7,10,12,-12,63,64,100,1000,2^62,typemin(Int),typemin(Int)+1,typemax(Int),typemax(Int)-1]
const pairs2=[(a,b) for a in E for b in E]
const SAMPLES=Any[
 (mod,pairs2),(ispow2,[(a,) for a in E]),(invmod,[(a,) for a in E]),(ndigits,[(a,) for a in E]),(gcd,pairs2),(fld,pairs2),(lcm,pairs2),(isqrt,[(a,) for a in E]),
 (Base.power_by_squaring,[(a,p) for a in E for p in (0,1,2,3,4,5,8,10,12,63,64,typemax(Int),-1,-2,-3,typemin(Int))]),
 (binomial,vcat([(a,b) for a in (0,1,2,5,10,61,67,-1,-2,-5,typemin(Int),typemax(Int)) for b in (0,1,2,3,5,33,34,-1)],[(a,typemax(Int)) for a in (-3,-2,-1,0,5,typemax(Int),typemin(Int))]))]
# WHAT=mem writes the image of two functions with memory instead, for Heap.antt
const MEM = get(ENV,"WHAT","")=="mem"
MEM && (empty!(SAMPLES); push!(SAMPLES,(reverse!,[(collect(1:k),) for k in 0:9]),(searchsortedfirst,[(sort!([(7i)%11 for i in 1:k]),x) for k in 0:8 for x in -1:11])))
# ---- numbering
# The second ten come after the first, so that every number given to the first ten stays: a proof names bodies and types by number.
const MORE=Any[(cld,pairs2),(mod1,pairs2),(fldmod,pairs2),(gcdx,pairs2),(bitrotate,pairs2),(factorial,[(a,) for a in vcat(E,19,20,21)]),(nextpow,[(2,a) for a in E]),
 (clamp,[(a,b,c) for a in E[1:2:end] for b in E[1:3:end] for c in E[2:3:end]]),
 (powermod,[(a,p,m) for a in E[1:2:end] for p in (0,1,2,5,10,-1,-3,typemax(Int),typemin(Int)) for m in (1,-1,0,2,7,-12,typemin(Int),typemax(Int))]),
 (Base.Checked.checked_mul,pairs2)]
const BATCHES = MEM ? Any[SAMPLES] : Any[SAMPLES,MORE]
const types=Any[Int64,Bool,Nothing,DataType,Symbol,String,Module,Float64,UInt64,Int128,UInt128,Int32,UInt32,Int8,UInt8,Int16,UInt16,DivideError,DomainError,OverflowError]
const TYPE=Union{Type,Core.TypeofVararg}      # `Vararg{T}` is no type in Julia, but the primitives on types take and give it
const syms=Any[]; const strs=Any[]; const mods=Any[]
num(l,@nospecialize x)=(i=findfirst(y->y===x,l); i===nothing ? (push!(l,x); length(l)-1) : i-1)
tnum(@nospecialize T)=(i=findfirst(y->y===T || (y isa Type && T isa Type && y==T && typeof(y)===typeof(T)),types); i===nothing ? (push!(types,T); length(types)-1) : i-1)
const PN=IdDict{Any,String}(Core.:(===)=>"egal",Core.:(<:)=>"subtype",Core._apply_iterate=>"apply_iterate",Core.throw=>"throw_",Core.tuple=>"tuple_",Core.ifelse=>"ifelse_",Core.memoryrefset! =>"memoryrefset")
const primset=Set{String}()
pname(@nospecialize f)=(n=get(PN,f,string(nameof(f))); push!(primset,n); n)
const INTS=Union{Base.BitInteger}
bits(x)=string(BigInt(reinterpret(unsigned(typeof(x)),x)))
units(x::Float64)=string(numerator(abs(Rational{BigInt}(x))*big(2)^1074))
vals(xs)=foldr((x,r)->"more ($x) ($r)",xs;init="empty")
const seenvals=Ref(0)
function val(@nospecialize v)
    v===nothing ? "nothing" : v isa Bool ? "bool $v" : v isa INTS ? "int $(tnum(typeof(v))) $(bits(v))" : v isa Float64 ? (isfinite(v) ? "flt $(signbit(v)) $(units(v))" : "strange") :
    v isa TYPE ? "ty $(tnum(v))" : v isa Symbol ? "sym $(num(syms,v))" : v isa String ? "str $(num(strs,v))" : v isa Module ? "md $(num(mods,v))" :
    v isa Core.Builtin || v isa Core.IntrinsicFunction ? "prim $(pname(v))" : v isa Tuple ? "tup ($(vals(Any[val(x) for x in v])))" :
    v isa Function && sizeof(v)==0 ? "fn $(tnum(typeof(v)))" :
    v isa Array ? "obj $(tnum(typeof(v))) ($(vals(Any["ref $(tnum(eltype(v))) ($(vals(Any[val(x) for x in v]))) 1",val(size(v))])))" :
    v isa Union{Memory,MemoryRef,TypeVar} ? error("value ",typeof(v)) :
    isstructtype(typeof(v)) && !ismutable(v) ? "obj $(tnum(typeof(v))) ($(vals(Any[val(getfield(v,i)) for i in 1:nfields(v)])))" : error("value ",typeof(v))
end
key1(@nospecialize T)= T===Core.TypeofBottom ? 4096+tnum(Union{}) : T isa Core.TypeEgal ? 4096+tnum(T.T) : T isa DataType && T.name===Type.body.name ? 4096+tnum(T.parameters[1]) : tnum(T)
keyv(@nospecialize v)= v isa TYPE ? 4096+tnum(v) : tnum(typeof(v))
code(@nospecialize v)= v===() ? 24576 : v isa Core.TypeofVararg ? 4096+tnum(v) : v isa Tuple{Symbol} ? 28672+num(syms,v[1]) : v isa Type ? 4096+tnum(v) : v isa Symbol ? 8192+num(syms,v) : v isa Module ? 12288+num(mods,v) : v isa Int && 0<=v<4096 ? 16384+v : v isa Function ? tnum(typeof(v)) : v isa Bool ? 20480+v : error("code ",typeof(v))
# ---- what type-level primitives answered: facts taken from rc1
const facts=Dict{String,Dict{Any,Any}}()
fact(p,k,@nospecialize r)=(d=get!(Dict{Any,Any},facts,p); haskey(d,k) ? (d[k]==val(r) || error("two answers ",p,k)) : (d[k]=val(r)); nothing)
fieldrows=Dict{Any,Int}()
function seen(@nospecialize(f),args,@nospecialize r)
    n=pname(f)
    if f===isa; fact(n,[keyv(args[1]),tnum(args[2])],r)
    elseif f===typeof; args[1] isa Tuple ? tuptype(args[1]) : args[1] isa Type && fact(n,[keyv(args[1])],r)
    elseif f===typeassert; fact("isa",[keyv(args[1]),tnum(args[2])],true)
    elseif f===getfield && args[1] isa Type; fact(n,[code(a) for a in args[1:2]],r)      # what a type says of itself, such as its flags
    elseif f===getfield && !(args[1] isa Tuple); args[2] isa Symbol && !(args[1] isa Module) && (fieldrows[[tnum(typeof(args[1])),num(syms,args[2])]]=Base.fieldindex(typeof(args[1]),args[2]))
    elseif f in (Core.sizeof,Core.nfields) || (n=="bitsizeof"); args[1] isa Type || isbits(args[1]) || args[1] isa Tuple || error("size of ",typeof(args[1])); fact(n,[keyv(args[1])],r)
    elseif f in (Core.apply_type,Core.fieldtype,Core.:(<:),Core.getglobal,Core.applicable); fact(n,[code(a) for a in args],r)
    end
    foreach(a->a isa Tuple && tuptype(a),args); r isa Tuple && tuptype(r); nothing
end
const tuples=Dict{Any,Int}()
tuptype(t)=(foreach(x->x isa Tuple && tuptype(x),t); tuples[[tnum(typeof(x)) for x in t]]=tnum(typeof(t)); foreach(x->x isa TYPE && fact("typeof",[keyv(x)],typeof(x)),t); nothing)
KBoot.HOOK[]=seen
# ---- the code
op(@nospecialize o)= o isa Core.SlotNumber ? "slot $(o.id)" : o isa Core.SSAValue ? "ssa $(o.id)" : o isa GlobalRef ? "lit ($(val(getglobal(o.mod,o.name))))" : o isa QuoteNode ? "lit ($(val(o.value)))" :
    o isa Expr && o.head===:static_parameter ? "sparam $(o.args[1])" : o isa Expr && o.head===:boundscheck ? "lit (bool true)" : o isa Expr && o.head in (:meta,:loopinfo,:inbounds) ? "lit nothing" : o isa Expr && o.head===:isdefined && o.args[1] isa Core.SlotNumber ? "defined $(o.args[1].id)" : o isa Expr ? error("the kernel has no form ",o) : "lit ($(val(o)))"
# a static parameter that the kernel has no value for is `strange`: the kernel gives it no value, so a run that reads it gets stuck
sparam(@nospecialize x)= x isa TypeVar ? "strange" : try val(x) catch; "strange" end
list(xs)= isempty(xs) ? "[]" : "[ "*join(xs,", ")*" ]"
function stmt(@nospecialize s)
    t="none"; s isa Expr && s.head===:(=) && (t="(some $(s.args[1].id))"; s=s.args[2])
    s isa Core.GotoNode && return "goto $(s.label)"; s isa Core.GotoIfNot && return "ifnot ($(op(s.cond))) $(s.dest)"; s isa Core.ReturnNode && return "ret ($(op(s.val)))"
    s isa Core.EnterNode && error("the kernel has no handlers"); s isa Core.NewvarNode && return "newvar $(s.slot.id)"
    s isa Expr && s.head in (:call,:new,:splatnew) && return "$(s.head===:splatnew ? "new_of" : s.head) $t $(list(op.(s.args)))"
    "atom $t ($(op(s)))"
end
# a lookup tree over 1..n or over sorted keys: `fork k l r` goes left below k
# `@isdefined x` where no way through the code has given x a value yet: then the answer is no, and the kernel, which only knows yes, is
# told so. JuliaLowering asks this of itself after a `while` loop ("loop-exit").
function undefined_at(ci,nargs)
    c=ci.code; n=length(ci.slotnames); may=[Set{Int}() for _ in c]; reached=falses(length(c)); reached[1]=true; todo=[1]
    while !isempty(todo)
        i=pop!(todo); s=c[i]; now=copy(may[i])
        s isa Expr && s.head===:(=) && s.args[1] isa Core.SlotNumber && push!(now,s.args[1].id); s isa Core.NewvarNode && delete!(now,s.slot.id)
        for j in (s isa Core.GotoNode ? [s.label] : s isa Core.GotoIfNot ? (s.cond===true ? [i+1] : s.cond===false ? [s.dest] : [i+1,s.dest]) : s isa Core.ReturnNode ? Int[] : [i+1])
            j>length(c) && continue; (reached[j] && issubset(now,may[j])) && continue; reached[j]=true; union!(may[j],now); push!(todo,j)
        end
    end
    function told(i,s)
        r=s isa Expr && s.head===:(=) ? s.args[2] : s; r isa Expr && r.head===:isdefined && r.args[1] isa Core.SlotNumber || return s
        x=r.args[1].id; (x<=nargs || x in may[i]) && return s; s===r ? QuoteNode(false) : Expr(:(=),s.args[1],QuoteNode(false))
    end
    Any[told(i,s) for (i,s) in enumerate(c)]
end
tree(ks,xs)= isempty(xs) ? "tip" : length(xs)==1 ? "leaf $(ks[1]) ($(xs[1]))" : (m=length(xs)÷2; "fork $(ks[m+1]) ($(tree(ks[1:m],xs[1:m]))) ($(tree(ks[m+1:end],xs[m+1:end])))")
entries=Any[]; bodies=Any[]; codes=String[]; bykey=Dict{Tuple,Any}()
bad=0
for batch in BATCHES
for (f,as) in batch, a in as
    a0=deepcopy(a); st=KBoot.run!(KBoot.start(f,a0...),200000)
    r=try (false,f(a...)) catch e; (true,e) end
    ok = st.done && st.failed==r[1] && (r[1] ? typeof(st.val)===typeof(r[2]) : (MEM ? isequal(st.val,r[2]) && isequal(a,a0) : st.val===r[2])); ok || (global bad+=1; println("KBoot differs: ",f,a," ",st.failed ? first(sprint(showerror,st.val),200) : st.val))
end
bad==0 || error("the Julia-side kernel is wrong")
before=Set(keys(bykey))
for (w,d) in KBoot.cache, (tt,c) in d
    k=Tuple(key1.(collect(tt.parameters))); bykey[k]=c
end
for k in sort!([k for k in keys(bykey) if !(k in before)]; by=k->(string(bykey[k].m),k))
    c=bykey[k]; b=findfirst(x->x[1]===c.m && x[2]===c.ci || x[1]===c.m && !isdefined(c.m,:generator),bodies)
    if b===nothing; push!(bodies,(c.m,c.ci,c)); b=length(bodies); ci=c.ci
        push!(codes,"record { args = $(c.nargs); va = $(c.isva); slots = $(length(ci.slotnames)); size = $(length(ci.code)); code = $(tree(1:length(ci.code),stmt.(undefined_at(ci,c.nargs)))) }"); end
    push!(entries,(k,b,c))
end
foreach(k->foreach(sparam,bykey[k].sp),sort!([k for k in keys(bykey) if !(k in before)]; by=k->(k[1],string(bykey[k].m),k)))
foreach(x->tnum(typeof(x[1])),batch)
end
sort!(entries;by=e->(string(e[3].m),e[1]))
where_(m)=string(m.name," ",basename(string(m.file)),":",m.line)
open(ARGS[1],"w") do io
    bs=codes
    groups=Dict{Int,Vector{Any}}(); for e in entries; push!(get!(Vector{Any},groups,e[1][1]),e); end
    gk=sort!(collect(keys(groups)))
    ent(e)="record { key = $(list(string.(e[1][2:end]))); body = $(e[2]); sparams = $(list(sparam.(collect(e[3].sp)))) }"
    ms=[list(ent.(groups[k])) for k in gk]
    fs=sort!(collect(keys(facts)))
    rows(d)=list(["record { asks = $(list(string.(k))); gives = $(d[k]) }" for k in sort!(collect(keys(d)))])
    ft=[(p,rows(facts[p])) for p in fs]
    sort!(collect(primset))
    println(io,"-- Written by export/export.jl from Julia 1.14.0-rc1$(PATCH=="" ? "" : " with the methods of $(basename(PATCH)) evaluated into Base"): the lowered code of the ten functions and of all that they reach.")
    println(io,"from Prim.Native.Nat use ℕ\nfrom std.Bool use false, true\nfrom std.List use List, [], ◌∷◌\nfrom std.Option use none, some")
    println(io,"from base.Kernel use Body, Entry, Fact, Image, Primitive, Stmt, Tree, Val, atom, bool, call, defined, empty, flt, fn, fork, goto, ifnot, int, leaf, lit, md, more, new, new_of, newvar, nothing, obj, prim, ref, ret, slot, sparam, ssa, str, strange, sym, tip, tup, ty")
    println(io,"from base.Kernel use ",join(sort!(collect(primset)),", "),"\n")
    for (i,b) in enumerate(bs); m,ci,c=bodies[i]; println(io,"-- ",where_(m),"   ",join([string(j," ",s) for (j,s) in enumerate(ci.slotnames)],", "),"\nabbrev pub body_$i : Body\nbody_$i = $b\n"); end
    println(io,"abbrev pub bodies : Tree Body\nbodies = $(tree(1:length(bs),["body_$i" for i in 1:length(bs)]))\n")
    for (k,m) in zip(gk,ms); println(io,"-- ",k>=4096 ? "$(types[k-4096+1]) as a function" : string(types[k+1]),"\nabbrev pub methods_$k : List Entry\nmethods_$k = $m\n"); end
    println(io,"abbrev pub methods : Tree (List Entry)\nmethods = $(tree(gk,["methods_$k" for k in gk]))\n")
    println(io,"-- what rc1's primitives on types answered, by their numbers below\nabbrev pub facts : Primitive → List Fact"); for (p,r) in ft; println(io,"facts $p = $r"); end; println(io,"facts _ = []\n")
    println(io,"-- a type's field by name: type, symbol, place\nabbrev pub fields : List (List ℕ)\nfields = $(list([list(string.([k...,v])) for (k,v) in sort!(collect(fieldrows))]))\n")
    println(io,"-- a tuple's type from its elements' types\nabbrev pub tuples : List Fact\ntuples = $(list(["record { asks = $(list(string.(k))); gives = ty $v }" for (k,v) in sort!(collect(tuples);by=p->p[1])]))\n")
    println(io,"abbrev pub image : Image\nimage = record { bodies = bodies; methods = methods; facts = facts; fields = fields; tuples = tuples; divide_error = $(val(DivideError())) }\n")
    for (f,_) in vcat(BATCHES...); println(io,"abbrev pub ",replace(string(nameof(f)),"!"=>""),"_fn : Val\n",replace(string(nameof(f)),"!"=>""),"_fn = fn ",tnum(typeof(f))); end
    println(io,"\n-- types"); for (i,t) in enumerate(types); println(io,"--   ",i-1," ",first(string(t),160)); end
    println(io,"-- symbols ",join(["$(i-1) $s" for (i,s) in enumerate(syms)],", ")); println(io,"-- modules ",join(["$(i-1) $s" for (i,s) in enumerate(mods)],", ")); println(io,"-- strings"); for (i,s) in enumerate(strs); println(io,"--   ",i-1," ",repr(s)); end
end
println(length(bodies)," bodies ",length(entries)," entries ",sum(length(b[2].code) for b in bodies)," statements ",length(types)," types; prims ",length(primset),": ",join(sort!(collect(primset))," "))
for (p,d) in facts; println("  facts ",p," ",length(d)); end; println("  tuples ",length(tuples)," fields ",length(fieldrows))
# ---- closed runs and primitives, each with what rc1 answers: ARGS[2] is the file for them
length(ARGS)<2 && exit()
const W="add, sub, neg, mul, flipsign, below_zero, mag, word, differ, mul_leaves, quot, rem, quot_leaves, up, slt, sle, ult, same_word, band, bor, bxor, flip, shl, lshr, ashr, low_zeros, digits, ones, widen, cut, unit, nearest, root, from_whole, fsqrt, ftrunc"
wrap(xs)=join(xs,",\n  ")
nrows=0; nprims=0
open(ARGS[2],"w") do io
    println(io,"-- Written by export/export.jl: what rc1 answers, against the kernel, by computing. First the primitives on edge values, then whole runs.")
    println(io,"from Prim.Native.Nat use ℕ\nfrom std.Bool use false, true\nfrom std.List use List, [], ◌∷◌\nfrom std.Path use refl, ◌≡◌\nfrom base.Image use image, ",join(sort!([string(nameof(f),"_fn") for (f,_) in vcat(BATCHES...)]),", "))
    println(io,"from base.Kernel use Out, State, bool, do_prim, done, empty, flt, gives, int, more, obj, raised, start, steps, throws, tup, ty")
    println(io,"from base.Kernel use ",join(sort!(collect(setdiff(primset,["egal","typeof","getfield","tuple_","throw_","apply_iterate","getglobal","isa","typeassert","subtype","fieldtype","apply_type","applicable","memoryrefnew","memoryrefget","sizeof","ifelse_"]))),", "))
    println(io,"from base.Words use $W\n")
    I=Core.Intrinsics
    ed(T)=unique(T[0,1,2,3,7,T(100),typemax(T),typemax(T)-T(1),typemin(T),typemin(T)+T(1),(typemax(T)>>1),(typemax(T)>>1)+T(1),~T(0),~T(0)-T(1)])
    function rowsof(name,f,argss)
        rs=String[]; ls=String[]
        for as in argss
            r=try "gives ($(val(f(as...))))" catch e; e isa DivideError ? "throws ($(val(e)))" : rethrow() end
            push!(ls,"do_prim image $name $(list(val.(as)))"); push!(rs,r); global nprims+=1
        end
        println(io,"prim_$(name)_$(nprims) : ◌≡◌ {A = List Out} [ ",wrap(ls)," ]\n  [ ",wrap(rs)," ]\nunfolding $(replace(W,","=>""))\nprim_$(name)_$(nprims) = refl\n")
    end
    for T in (Int64,UInt64,Int128,Int8)
        P=[Any[a,b] for a in ed(T) for b in ed(T)]; S=[Any[a] for a in ed(T)]
        for (n,f) in (("add_int",I.add_int),("sub_int",I.sub_int),("mul_int",I.mul_int),("flipsign_int",I.flipsign_int),("and_int",I.and_int),("or_int",I.or_int),("xor_int",I.xor_int),("slt_int",I.slt_int),("sle_int",I.sle_int),("ule_int",I.ule_int),("eq_int",I.eq_int),("ult_int",I.ult_int),("checked_smul_int",I.checked_smul_int),("checked_sdiv_int",I.checked_sdiv_int),("checked_srem_int",I.checked_srem_int)); rowsof(n,f,P); end
        rowsof("sdiv_int",I.sdiv_int,[p for p in P if p[2]!=0 && !(reinterpret(signed(T),p[2])==-1 && reinterpret(signed(T),p[1])==typemin(signed(T)))])
        T in (UInt64,Int128) && for (n,f) in (("checked_udiv_int",I.checked_udiv_int),("checked_urem_int",I.checked_urem_int)); rowsof(n,f,P); end
        for (n,f) in (("neg_int",I.neg_int),("not_int",I.not_int),("cttz_int",I.cttz_int),("ctlz_int",I.ctlz_int),("ctpop_int",I.ctpop_int)); rowsof(n,f,S); end
        sh=[Any[a,UInt64(k)] for a in ed(T) for k in (0,1,2,8sizeof(T)-1,8sizeof(T),8sizeof(T)+1,typemax(UInt64))]
        rowsof("shl_int",I.shl_int,sh); rowsof("ashr_int",I.ashr_int,sh); rowsof("lshr_int",I.lshr_int,sh)
    end
    rowsof("sext_int",I.sext_int,[Any[Int128,a] for a in ed(Int64)]); rowsof("zext_int",I.zext_int,vcat([Any[Int128,a] for a in ed(Int64)],[Any[Int64,b] for b in (false,true)])); rowsof("trunc_int",I.trunc_int,[Any[Int64,a] for a in vcat(ed(Int128),Int128[2^62,big(2)^64,big(2)^65+5])]); rowsof("bitcast",I.bitcast,[Any[UInt64,a] for a in ed(Int64)])
    F=Int[ed(Int64);[2^53+k for k in -2:5];[2^54+k for k in -3:9];[2^62+k*127 for k in -9:9];[3037000499^2+k for k in -1:1];[(2^30+7)^2+k for k in -1:1];[reinterpret(Int,UInt(k)*0x9e3779b97f4a7c15) for k in 1:20]]
    fl=[Float64(x) for x in F]
    rowsof("sitofp",I.sitofp,[Any[Float64,x] for x in F]); rowsof("sqrt_llvm",I.sqrt_llvm,[Any[x] for x in vcat(filter(>=(0),fl),[2.0,0.5,1/3,5e-324,2.2250738585072014e-308,1e300,1.7976931348623157e308,1e-310])])
    G=vcat(fl[1:14],[0.0,-0.0,0.5,-0.5,1.5,-1.5,2.5,3037000499.97605,1e15+0.5,-1e15-0.25,5e-324])
    rowsof("trunc_llvm",I.trunc_llvm,[Any[x] for x in G]); PG=[Any[a,b] for a in G for b in G]
    for (n,f) in (("lt_float",I.lt_float),("le_float",I.le_float),("eq_float",I.eq_float)); rowsof(n,f,PG); end
    rowsof("sub_float",I.sub_float,[p for p in PG if !signbit(p[1]) && !signbit(p[2])])
    rowsof("fptosi",I.fptosi,[Any[Int64,x] for x in G if abs(x)<2.0^63])
    println(io,"-- how a run ended: a value, or the type of what it raised\ndata End : Type 0 where\n  value : State → End\n  threw : ℕ → End\nabbrev ended : State → End\nended (raised (obj t _)) = threw t\nended s = value s\n")
    for (f,as) in vcat(BATCHES...)
        f===factorial && (as=[a for a in as if a[1]<=20])      # above, the kernel gets stuck where the error's text is put together
        as = length(as)>90 ? [as[1+(7919i)%length(as)] for i in 0:89] : as;   # every so many would keep to a few of the last arguments
         n=nameof(f)
        for a in as
            st=KBoot.run!(KBoot.start(f,a...),200000); st.steps>25000 && continue; global nrows+=1
            println(io,"run_$(nrows) : ended (steps image $(st.steps) (start image [ $(n)_fn, $(join(val.(a),", ")) ])) ≡ ",st.failed ? "threw $(tnum(typeof(st.val)))" : "value (done ($(val(f(a...)))))","   -- $n$a\nunfolding $(replace(W,","=>""))\nrun_$(nrows) = refl")
        end
    end
end
println(nprims," primitive answers, ",nrows," runs")
