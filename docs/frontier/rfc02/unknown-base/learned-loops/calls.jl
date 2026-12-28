# The calls that the search starts from, how their arguments are made, and the pairs of vectors that the scripts learn from.
# Each letter is an argument: a and b are two vectors with storage of their own, p is iszero, f is identity, o is +, x is 7.
include(joinpath(ENV["ARRAYS"],"folds","common.jl"))
function makeargs(sig,a,b=copy(a))
    table=Dict{Char,Any}('a'=>a,'b'=>b,'p'=>iszero,'f'=>identity,'o'=>+,'x'=>7,
        'i'=>1,'n'=>length(a),'d'=>-,'l'=>isless,'t'=>Int,'r'=>1:length(a),
        'g'=>isodd,'h'=>abs,'q'=>isequal,'e'=>isone,'s'=>Base.Order.Forward)
    Any[table[c] for c in sig]
end
function vectors(n,r)
    a= r==1 ? collect(1:n) : r==2 ? zeros(Int,n) : r==3 ? fill(7,n) :
       r==4 ? collect(n:-1:1) : [mod(i,3) for i=1:n]
    a,copy(a)
end
# Only these calls: the interpreter of the exporter runs them, so none may touch the outside.
const API = [
"a" => "sum prod minimum maximum extrema any all count argmin argmax findfirst findlast findall findmin findmax allequal allunique unique unique! sort sort! sortperm sortslices issorted isperm invperm invperm! permutedims reverse reverse! bitreverse circshift! iszero isone isascii isvalid ascii zero one foldl length size ndims isempty first last only firstindex lastindex eachindex axes keys pairs values collect copy deepcopy similar empty empty! pop! popfirst! front tail rest popat! vec reshape dropdims transpose adjoint Array Vector tuple Tuple cat vcat hcat hvcat hvncat hvcat_fill! extrema! gcd lcm cumsum cumprod diff accumulate indexin union intersect symdiff setdiff union! intersect! symdiff! setdiff! hash objectid sizeof summarysize sizeof count_ones count_zeros + - * ~ ! abs abs2 sign signbit real imag conj conj! float big complex widen signed unsigned inv sqrt sumabs reduce factorial digits magnitude string repr join bitstring extrema identity",
"pa ga fa da ha ea" => "any all count findfirst findlast findall findmin findmax argmin argmax filter filter! map map! foreach mapreduce indexin skipmissing minimum maximum extrema sum prod allequal allunique unique unique! sort sort! issorted in ∈ ∉ partition",
"oa da la" => "reduce foldl foldr accumulate mapreduce accumulate! any all extrema prod sum",
"foa fda poa hoa" => "mapfoldl mapfoldr mapreduce",
"pai" => "findnext", "pan" => "findprev",
"ax" => "searchsortedfirst searchsortedlast searchsorted insorted findfirst findlast fill! push! pushfirst! sizehint! circshift",
"xa" => "in ∈ ∉ isequal == isless < > cmp + - * div mod rem min max",
"ai" => "first last getindex isassigned checkbounds popat! deleteat! keepat! selectdim size axes unique unique! sort! partialsort partialsort! partialsortperm reverse reverse! resize! repeat push! pushfirst! findnext",
"an" => "findprev","ain" => "reverse reverse! splice! getindex",
"ar" => "getindex view copyto! deleteat! keepat! sort! partialsort partialsort! partialsortperm!",
"axi" => "setindex!","aix" => "insert!",
"ab" => "== != < <= > >= ≤ ≥ cmp isequal isless isapprox isdisjoint issubset issetequal ⊆ ⊇ ⊊ ⊋ in ∈ ∉ contains startswith endswith min max minmax + - * div mod rem & | xor indexin findall eachindex setdiff intersect union symdiff setdiff! intersect! union! symdiff! deleteat! keepat! getindex view append! prepend! cat vcat hcat hvcat zip map copyto! copy! cumsum! cumprod! permute! invpermute! permutedims! sortperm! replace! reverse! merge merge! extrema! maximum! minimum! sum! prod! any! all! reducedim! push! pushfirst! circshift!",
"fab dab pab hab" => "map! filter! map foreach",
"oab" => "map! map foreach accumulate! reduce mapreduce",
"aibin" => "copyto!", "abx" => "circshift!", "ta" => "collect convert reinterpret",
"la" => "max min minmax", "as" => "issorted searchsortedfirst", "axins" => "searchsortedfirst searchsortedlast searchsorted",
"par" => "findall", "aib" => "splice!", "fa" => "mapreduce"]
function calls()
    jobs=Tuple{String,String}[]
    for (sigs,names) in API, sig in split(sigs), name in split(names)
        s=Symbol(name)
        isdefined(Base,s) && !Base.isdeprecated(Base,s) || continue
        f=getglobal(Base,s)
        f isa Function && !(f isa Core.Builtin) || continue
        args=makeargs(sig,collect(1:5))
        applicable(f,args...) || continue
        push!(jobs,(name,sig))
    end
    unique(jobs)
end

# The pairs for scans/learn.jl. The two vectors differ in the first, a middle or the last place, or not at all.
function samples()
    v=Tuple{V,V}[]
    for n in (0,1,2,3,5,8)
        for r in 1:4
            push!(v,vectors(n,r))
        end
        n==0 && continue
        for xs in ([7,-8,7,-8,0,2,-2,1],[typemin(Int),0,0,1,2,4,6,typemax(Int)],
                   [typemax(Int),1,typemin(Int),3,0,-1,-1,-2])
            a=xs[1:n]
            push!(v,(copy(a),copy(a)))
        end
        for j in unique([1,cld(n,2),n]), d in (-1,1)
            a,b=vectors(n,1)
            b[j]+=d
            push!(v,(a,b))
        end
    end
    unique(v)
end
function row(s)
    t=split(s,'\t')
    (;id=t[1],name=t[2],sig=t[3],r=parse(Int,t[4]),method=t[5],file=t[6],
        line=parse(Int,t[7]),back=parse(Int,t[8]),pc=parse(Int,t[9]),mode=t[10])
end
restricted(r)=r.name in ("permute!","invpermute!","invperm!","deleteat!","keepat!") ||
    (r.name in ("getindex","view") && r.sig=="ab")
owner(m,r)=!isnothing(m) && m.line==r.line && string(m.name)==r.method &&
    basename(string(m.file))==r.file
