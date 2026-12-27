# Parse one candidate line, then rebuild a call from scalar syntax alone.
# Never execute a file from the corpus or expand a test macro.
const compare = Set(Symbol.(split("== === != !== < <= > >= ≤ ≥ ≠ ≈ isapprox isequal isless iszero isone isreal isinteger signbit isnan isinf isfinite issubnormal")))
const discrete = Set(Symbol.(split("floor ceil round trunc sign")))
const floating = Set(Symbol.(split("Float64 Float32 Float16 float eps floatmin floatmax prevfloat nextfloat sqrt cbrt hypot exp exp2 exp10 expm1 log log1p log2 log10 sin cos tan sind cosd tand sinpi cospi tanpi sinc cosc asin acos atan sinh cosh tanh sech asinh acosh atanh deg2rad rad2deg muladd fma")))
const ops = union(compare, discrete, floating, Symbol.(split("+ - * / ^ % div mod rem abs abs2 inv min max copysign flipsign ! real imag complex")))
const atoms = Set(Symbol.(split("pi π ℯ Inf Inf32 Inf16 NaN NaN32 NaN16 Float64 Float32 Float16 Int im")))
isfloat(x) = x isa AbstractFloat || x isa Symbol && x in atoms && x !== :Int ||
    x isa Expr && (x.args[1] in floating || any(isfloat,x.args[2:end]))
function safe(x)
    x isa Union{Int,Float32,Float64,UInt8,UInt16,UInt32,UInt64,Bool} && return true
    x isa Symbol && return x in atoms
    x isa Expr && x.head === :call && length(x.args) in 2:5 && x.args[1] in ops || return false
    all(safe,x.args[2:end])
end
function pick(raw)
    s = strip(replace(raw,r"^julia> "=>""))
    length(s) <= 240 && !occursin(r"[\x00-\x08\x0e-\x1f`\x22\x24]",s) || return :text
    ex = Meta.parse(s;raise=false)
    kwargs = Any[]
    if Meta.isexpr(ex,:macrocall) && ex.args[1] === Symbol("@test") && length(ex.args)>=3
        for arg in ex.args[4:end]
            Meta.isexpr(arg,:(=)) && arg.args[1] in (:atol,:rtol) && safe(arg.args[2]) || return :options
            push!(kwargs,Expr(:kw,arg.args...))
        end
        ex=ex.args[3]
    end
    if Meta.isexpr(ex,:call) && ex.args[1] === :println && length(ex.args)==2
        ex=ex.args[2]
    end
    Meta.isexpr(ex,:call) && (ex.args[1] in compare || ex.args[1] in discrete || ex.args[1] === :!) || return :shape
    safe(ex) || return :open
    isfloat(ex) || return :no_float
    isempty(kwargs) || ex.args[1] in (:≈,:isapprox) || return :options
    append!(ex.args,kwargs)
    ex
end
function survey(root,profile)
    counts = Dict{Symbol,Int}()
    open(joinpath(root,profile*".tsv"),"w") do out
        for line in eachline(joinpath(root,"lines.tsv"))
            source,path,num,raw=split(line,'\t';limit=4)
            ex=pick(raw)
            if ex isa Symbol
                counts[ex]=get(counts,ex,0)+1
                continue
            end
            value = try
                f = Core.eval(Main,:(()-> $ex))
                r = Base.invokelatest(f)
                r isa Real ? repr(r) : "other"
            catch e
                "error:" * string(nameof(typeof(e)))
            end
            println(out,join((source,path,num,value,ex.args[1],raw),'\t'))
        end
    end
    println(counts)
end
abspath(PROGRAM_FILE) == (@__FILE__) && survey(ARGS...)
