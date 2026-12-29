# Transport closed reference types to the state's constructors. The
# only image-specific data used for this is its declaration numbering.
using Serialization

list(xs) = isempty(xs) ? "[]" : "[ " * join(xs, ", ") * " ]"
bytes(x) = list(Int.(codeunits(string(x))))

function emit(id)
    numbers = Dict{Tuple{String,String}, Int}()
    for line in eachline(joinpath(id, "names.tsv"))
        n, m, s = split(line, '\t')
        @assert !haskey(numbers, (m,s))
        numbers[(m,s)] = parse(Int, n)
    end
    labels = IdDict{TypeVar, Int}()
    function binder(v)
        i = get!(labels, v, 1000000 + length(labels))
        "(S.tvar (S.start $i) $(bytes(v.name)) $(ty(v.lb)) $(ty(v.ub)))"
    end
    function value(x)
        x isa Symbol && return "(S.sym $(bytes(x)))"
        x === Core && return "(S.def $(ty(Module)) 0)"
        x isa Core.AddrSpace{Core} && return "(S.bits $(ty(typeof(x))) $(Int(reinterpret(UInt8,x))))"
        x isa Integer && return "(S.bits $(ty(typeof(x))) $(BigInt(unsigned(x))))"
        @assert x isa Union{Type,TypeVar,Core.TypeofVararg} x
        "(S.typ $(ty(x)))"
    end
    function ty(t)
        if t isa DataType
            n = numbers[(string(t.name.module), string(t.name.name))]
            ps = "S.empty"
            for p in Iterators.reverse(t.parameters)
                ps = "(S.more $(value(p)) $ps)"
            end
            return "(S.named $n $ps)"
        end
        t === Union{} && return "S.bottom"
        t isa Union && return "(S.union $(ty(t.a)) $(ty(t.b)))"
        t isa TypeVar && return "(S.var $(binder(t)))"
        t isa UnionAll && return "(S.every $(binder(t.var)) $(ty(t.body)))"
        t isa Core.TypeEgal && return "(S.only $(value(t.T)))"
        t isa Core.TypeEq && return "(S.type $(value(t.T)))"
        t isa Core.TypeofVararg || error(t)
        isdefined(t,:N) ? "(S.varargs $(ty(t.T)) $(value(t.N)))" : "(S.vararg $(ty(t.T)))"
    end
    queries, answers = deserialize(joinpath(id, "reference.jls"))
    open(joinpath("src", id*"Score.antt"), "w") do io
        println(io, """
            from Prim.Native.Nat use ℕ
            from std.Path use refl, ◌≡◌
            from std.Bool use true
            from std.List use List, [], ◌∷◌
            use julia.State as S
            from roster.$(id)Image use image, exclusions, without_method
            from roster.Measure use observe, agree
            """)
        for (i, (q, ss)) in enumerate(zip(queries, answers))
            println(io, "abbrev q$i : List ℕ")
            println(io, "q$i = observe image.defs without_method exclusions ",
                list(map(ty,collect(q.parameters))), " ", list(map(ty,ss)))
            println(io, "pub agrees$i : agree image.defs ",
                list(map(ty,collect(q.parameters))), " ", list(map(ty,ss)), " ≡ true")
            println(io, "agrees$i = refl")
        end
        println(io, "abbrev pub results : List (List ℕ)")
        println(io, "results = ", list(["q$i" for i in eachindex(queries)]))
    end
    cp(joinpath(id, id*"Image.antt"), joinpath("src", id*"Image.antt"); force=true)
end
foreach(emit, ARGS)
