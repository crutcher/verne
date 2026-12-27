# The domain recipes are explicit so that adding an argument never runs
# arbitrary test source. The same inserter drives both arms.
using Dates
@assert VERSION == v"1.14.0-rc1"
field(x) = replace(string(x), '\t'=>" ", '\n'=>" ")
emit(xs...) = println(join(field.(xs), '\t'))

function observe(f,args)
    try
        (false, f(args...))
    catch e
        e isa InterruptException && rethrow()
        (true, nameof(typeof(e)))
    end
end

function runpair(name, recipe, f, alternatives, deciders, accepts)
    seeds = Any[]
    for (a,b) in alternatives
        for xs in (a,b)
            bad, y = observe(f,xs)
            push!(seeds, (xs,bad,y))
            emit("seed",name,recipe,length(seeds),repr(xs),bad ? "throw" : "pass",repr(y))
        end
    end
    seen = Set{String}()
    for (i,(xs,bad,y)) in enumerate(seeds)
        bad || continue
        key = repr((typeof(xs),xs))
        key in seen && continue
        push!(seen,key)
        j = isodd(i) ? i+1 : i-1
        reuse = seeds[j][2]
        if reuse
            j = findfirst(r -> !r[2], seeds)
            if isnothing(j)
                emit("unmatched",name,recipe,i)
                continue
            end
        end
        @assert length(xs) == length(seeds[j][1])
        emit("match",name,recipe,i,j,reuse)
        for d in deciders, slot in 1:length(xs)+1
            for (arm,idx) in (("throw",i),("pass",j))
                vs = seeds[idx][1]
                args = (vs[1:slot-1]..., d, vs[slot:end]...)
                fail, result = observe(f,args)
                ok = !fail && accepts(result,args,d,slot) === true
                emit("trial",name,recipe,i,idx,arm,repr(d),slot,ok ? "yes" : fail ? "error" : "other",repr(result))
            end
        end
    end
end

# A selector chooses the first supplied alternative, with its own sentinel.
function choose(name, f)
    sentinel = f === something ? nothing : missing
    function correct(y,args,d,k)
        x = first(a for a in args if a !== sentinel)
        isequal(y, f === something && x isa Some ? something(x) : x)
    end
    s = sentinel
    runpair(name,"select",f,[((s,s),(s,7))],Any[1,"ok",Some(nothing)],correct)
end

rat(x) = Int8(x)//Int8(1)
function scalar(name,f)
    if name in ("+","*")
        cases = [((rat(a),rat(b)),(rat(a),rat(1))) for (a,b) in [(100,80),(-100,-90),(15,12)]]
        ds = name == "*" ? Any[missing,rat(0)] : Any[missing]
        runpair(name,"exact",f,cases,ds,(y,args,d,k)->isequal(y,d))
    elseif name in ("min","max")
        d = name == "min" ? typemin(Int) : typemax(Int)
        # Include incomparable pairs. A failure still needs a documented domain.
        cases = Any[((1,"a"),(1,0)),((nothing,2),(3,2)),((1,2im),(1,2))]
        runpair(name,"order",f,cases,Any[missing,d],(y,args,d,k)->isequal(y,d))
    else
        d = name == "&" ? false : name == "|" ? true : missing
        runpair(name,"logic",f,Any[((true,nothing),(true,false)),((true,missing),(false,missing))],
            Any[d],(y,args,d,k)->isequal(y,d))
    end
end

# Both ranges contain just one element. Their steps need not have a
# representable common multiple. All unions and differences stay small.
function sets(name,f)
    for T in (Int8,Int64)
        oneat(s) = T(1):T(s):T(1)
        m = typemax(T)
        cases = [((oneat(a),oneat(b)),(oneat(c),oneat(b))) for (a,b,c) in
            [(m,2,3), (m-1,5,2), (m-2,7,1)]]
        if name == "intersect"
            ds = Any[T(1):T(1):T(0),T[],Set{T}()]
            ok = (y,args,d,k)->isempty(y)
        else
            ds = Any[T[1,2], Set(T[1,2])]
            ok = (y,args,d,k)->Set(y) == (name == "union" ? Set(T[1,2]) : k == 1 ? Set(T[2]) : Set{T}())
        end
        runpair(name,string(T),f,cases,ds,ok)
    end
end

function paths(name,f)
    cases = [(("a",b),("a","b")) for b in ("","..","/b","\0",String(UInt8[0xff]))]
    # POSIX path functions here are purely lexical. No file is opened.
    runpair(name,"root",f,cases,["/anchor"],(y,args,d,k)->k == 3 && y == d)
end

function dates(name,f)
    if name == "Time"
        cases = [((Minute(2),Hour(x)),(Minute(2),Hour(i))) for (i,x) in enumerate((25,-1,48))]
        ds = [Hour(0),Hour(12)]
        ok = (y,args,d,k)->hour(y)==Dates.value(d)
    else
        cases = [((Month(x),Day(y)),(Month(x),Day(15))) for (x,y) in [(2,30),(4,31),(6,0)]]
        ds = [Day(1),Day(28)]
        ok = (y,args,d,k)->day(y)==Dates.value(d)
    end
    runpair(name,"override",f,cases,ds,ok)
end

function applycase(name,f)
    if name == "replace"
        # Both matches have the same priority by length. Order breaks the tie.
        decimal(s) = string(parse(Int,s))
        cases = [((r"."=>decimal,"z"=>"z"),("q"=>decimal,"z"=>"z"))]
        runpair(name,"rules",(ps...)->replace("x",ps...),cases,["x"=>"",r"."=>""],
            (y,args,d,k)->y=="")
        return
    end
    for (tag,g,cases) in [
        ("absent",something,Any[(([nothing],[nothing]),([nothing],[1]))]),
        ("overflow",+,Any[(([rat(100)],[rat(80)]),([rat(100)],[rat(1)]))])]
        function applied(vs...)
            name == "mapreduce" && return mapreduce(g,+,vs...;init=0)
            name == "Iterators.map" && return collect(Iterators.map(g,vs...))
            f(g,vs...)
        end
        function emptyresult(y,args,d,k)
            name == "mapreduce" && return y == 0
            name == "foreach" && return isnothing(y)
            isempty(y)
        end
        runpair(name,tag,applied,cases,Any[Int[],(),String[]],emptyresult)
    end
end

function scan(name,f)
    if name in ("any","all")
        b = name == "all"
        cases = Any[(([b],Bool[]),([b],[b])),((Bool[],[b]),([!b],[b]))]
        ds = Any[[!b]]
        ok = (y,args,d,k)->y === !b
    else
        cases = Any[(([0],Int[]),([0],[1])),((Int[],[1]),([1],[2]))]
        d = name == "minimum" ? typemin(Int) : name == "maximum" ? typemax(Int) : missing
        ds = Any[[d]]
        ok = (y,args,d,k)->isequal(y,name == "extrema" ? (missing,missing) : first(d))
    end
    runpair(name,"first",(xs...)->f(first,xs),cases,ds,ok)
end

function fold(name,f)
    for op in ( +, * )
        name == "sum" && op !== (+) && continue
        name == "prod" && op !== (*) && continue
        cases = [((rat(a),rat(b)),(rat(a),rat(1))) for (a,b) in [(100,80),(-100,-90),(17,10)]]
        ds = op === (+) ? Any[missing] : Any[missing,rat(0)]
        reduceit(xs...) = name in ("sum","prod") ? f(xs) : f(op,xs)
        runpair(name,string(op),reduceit,cases,ds,(y,args,d,k)->isequal(y,d))
    end
end

const groups = Dict("choose"=>choose,"scalar"=>scalar,"sets"=>sets,"paths"=>paths,
    "dates"=>dates,"apply"=>applycase,"scan"=>scan,"fold"=>fold)
for name in ARGS[2:end]
    f = name == "Iterators.map" ? Iterators.map : getfield(Main,Symbol(name))
    groups[ARGS[1]](name,f)
end
