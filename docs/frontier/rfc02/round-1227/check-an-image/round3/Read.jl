# Use the same scalar and literal decoder as in the five-script pilot.
# Replace only the resolution of Main.#t001 with the fresh wrapper's type.
# The published image and its AnTT replay always keep their original names.
module Read
using Main.Source
path = joinpath(Source.def,"tools/readback.jl")
src = read(path,String)
segment(a,b) = src[first(findfirst(a,src)):prevind(src,first(findfirst(b,src)))]
Base.include_string(@__MODULE__,segment("check(ok::Bool","module_of(n) ="),path)
# Self-parented package roots live in the system image. A child path
# must terminate there, at Core, Base or Main.
function module_of(n,remaining=length(IMAGE[:modules]))
    remaining>0 || error("module cycle")
    name,parent=IMAGE[:modules][n+1]
    sym=Symbol(text(name))
    mod=if n<=2
        (Core,Base,Main)[n+1]
    elseif parent==n && sym===:Compiler
        Core.Compiler
    elseif parent==n
        only(m for m in Base.loaded_modules_array() if nameof(m)===sym && parentmodule(m)===m)
    else
        getglobal(module_of(parent,remaining-1),sym)::Module
    end
    check(nameof(mod)===sym && (n>2 || parent==(0,2,2)[n+1]),"module path")
    mod
end
const wrapper = Ref{Symbol}()
function declared(n)
    d=IMAGE[:types][n+1]
    name,m = text(d[:name]),module_of(d[:home])
    name=="#t001" && m===Main && return typeof(getglobal(Main,wrapper[]))
    isdefinedglobal(m,Symbol(name)) ? getglobal(m,Symbol(name)) : typeof(getglobal(m,Symbol(chopprefix(name,"#"))))
end
Base.include_string(@__MODULE__,segment("const SAID","start(v::Term)"),path)
# A freshly allocated variable has no initial object number. Reserve
# negative numbers just for these references, separately in each image.
const fresh=Dict{String,Int}()
function start(v::Term)
    r=v.args[1]
    r.head=="start" && return Int(only(r.args))
    check(r.head=="made","variable reference")
    get!(fresh,repr(r),-1-length(fresh))
end
# A fresh variable is never a declaration's placeholder. Keep its
# identity when a later method's bind clears temporary variables.
function tyvar(v::Term)
    k=start(v)
    check(get!(SAID,k,v)==v,"two descriptions for variable ",k)
    haskey(THEIRS,k) && return THEIRS[k]
    store=k<0 ? THEIRS : MADE
    get!(() -> TypeVar(Symbol(text(v.args[2])),ty(v.args[3]),ty(v.args[4])),store,k)
end
Base.include_string(@__MODULE__,segment("function bind(vars","const OBJECTS"),path)
pilot = read(joinpath(@__DIR__,"../round2/reader.jl"),String)
Base.include_string(@__MODULE__,pilot[first(findfirst("const infos",pilot)):prevind(pilot,first(findlast("Base.include_string",pilot)))])
Base.include_string(@__MODULE__,segment("# ---- Code","# ---- The comparisons"),path)

Base.include_string(@__MODULE__,segment("function check_declaration","\"Checks one method"),path)
function load(dir,id,thunks)
    foreach(empty!, (IMAGE,SAID,THEIRS,MADE,infos,handles,fresh))
    wrapper[]=Source.entry(id)
    append!(infos,thunks)
    a=parsed(read(joinpath(dir,"raw",id,"trace"),String))
    check(a[:last]==a[:first]==length(a[:defs][:events]), "world changed")
    check(present(a[:ending]).head=="returned","discovery failed: ",a[:ending])
    merge!(IMAGE,a[:defs])
    IMAGE[:heap]=a[:initial]
    reverse(a[:entries])
end
end
