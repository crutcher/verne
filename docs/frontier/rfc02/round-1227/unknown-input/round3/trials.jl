# Recreate the draw, then ask rc1 for expected answers. Each trial
# calls the original step directly in the generated proof.
include("draw.jl")
literal(x::Bool) = string(x)
literal(x::Int64) = string(reinterpret(UInt64,x))

value(x::Int64) = "bits K.Int64 $(literal(x))"
value(x::Bool) = "bool $(literal(x))"
value(x::Tuple{Int64,Int64}) = "tuple_of [ K.Int64, K.Int64 ] [ $(value(x[1])), $(value(x[2])) ]"
value(x::Tuple{Bool,Nothing}) = "tuple_of [ K.Bool, K.Nothing ] [ $(value(x[1])), unit ]"
function expected(f, args)
    try
        v = f(args...)
        "some (returned ($(value(v))))"
    catch ex
        ex isa BoundsError && return "bounds"
        ex isa DivideError && return "bad"
        rethrow()
    end
end

function trials(folder)
    sample = open(joinpath(folder,"draw.txt"), "w") do file
        redirect_stdout(file) do
            draw()
        end
    end
    fs = [a.f for a in sample]
    @assert fs == [isnegative, zero, digits, fldmod1, firstindex, (|), (<<), iterate, size, min]
    append!(fs, [div, rem])
    budgets = [7,11,4100,337,18,4,235,4,118,29,4,4]
    lo, hi = typemin(Int64), typemax(Int64)
    pairs = [(37,3),(-37,3),(-37,-3),(37,-3),(6,3),(lo,-1),(0,0),(hi,lo)]
    flags = [(false,false),(true,false),(false,true),(true,true)]
    inputs = [
        [(lo,),(-1,),(0,),(hi,)], [(-37,),(hi,)], [(7,),(37,)], pairs,
        [(37,lo),(0,1),(-1,hi)], [(lo,hi),(37,2)], [(37,2),(-37,-1),(lo,-64),(1,65),(0,0)],
        [(false,),(true,)], flags, flags, pairs, pairs
    ]
    open(joinpath(folder,"project","src","Trials.antt"),"w") do io
        println(io, """
        from std.Bool use true, false
        from std.List use [], ◌∷◌
        from std.Option use some
        from std.Path use refl, ◌≡◌
        from julia.State use returned, bits
        from julia.Rows use bool, unit, tuple_of
        use julia.Known as K
        use openbase.Sample as S
        from openbase.Inputs use unary, pair, flag, flags
        from openbase.Baseline use after, bounds
        from openbase.Division use bad
        from openbase.Wall use storage, ended
        """)
        count = 0
        for (i,f) in enumerate(fs), (j,args) in enumerate(inputs[i])
            count += 1
            if i == 3
                x = only(args)
                cells = join(("some ($(value(d)))" for d in f(x)),", ")
                goal = "storage (ended $x) ≡ [ $cells ]"
            else
                n = budgets[i]
                init = i in (1,2) ? "unary" : i == 8 ? "flag" : i in (9,10) ? "flags" : "pair"
                terms = literal.(args)
                arg = length(args) == 1 ? only(terms) : "($(join(terms,", ")))"
                goal = "after $n ($init S.call$i $arg) ≡ $(expected(f,args))"
            end
            println(io, "case_",i,"_",j," : ",goal,"\ncase_",i,"_",j," = refl\n")
        end
        println("Native comparisons written = ", count)
    end
end
trials(only(ARGS))
