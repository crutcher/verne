# Splat expansion itself can be observable. Save all argument expressions
# first, then expand the splat at the point of the read.
function extra(add)
    for inds in ("s", "Iterators.Stateful((1,))",
                 "((log[]+=1; i) for i in (1,))", "((log[]+=1; s[1]) for i in (1,))"),
        before in ("", "1,"), after in ("", ",1", ",(s[1]=2; 1)"),
        rhs in ("(s[1]=2)", "(log[]+=10; 3)", "try 2 finally s[1]=2 end"),
        op in ("+=", "::Int +=", ".+=")
        vals=op==".+=" ? "[[1],[2]]" : "[1,2]"
        shape=isempty(before) ? "(2,1,1)" : "(1,2,1)"
        init="s=[1]; log=Ref(0); v=reshape($vals,$shape); I=$inds"
        for ref in (false,true)
            snapshot=isempty(after) ? "t=(I...,)" : "u=$(after[2:end]); t=(I...,)"
            stmt=ref ? "$snapshot; v[$(before)t...$(isempty(after) ? "" : ",u")]$op $rhs" :
                       "v[$(before)I...$after]$op $rhs"
            add(ref ? "frozen" : "splat","","$init; $stmt; (vec(v),log[],s[])")
            # These are scalar indices. The macro uses its own expander,
            # but reading one element has the same semantics here.
            ref || add("views","","$init; @views $stmt; (vec(v),log[],s[])")
        end
    end
end

# Each program has fresh globals. Keep expansion errors separate from calls.
function observe(code)
    m = Module(:Probe)
    f = try
        Base.include_string(m, "function runprobe()\n$code\nend\nrunprobe", "case.jl")
    catch e
        e isa LoadError || rethrow()
        return (:definition, typeof(e.error))
    end
    try
        (:value, Base.invokelatest(f))
    catch e
        e isa InterruptException && rethrow()
        (:throw, typeof(e))
    end
end

function compare_grid(label, rows, frozen)
    changed = thrown = same_error = rejected = 0
    for (a,b) in zip(rows,frozen)
        @assert b[1] != :definition
        if isequal(a,b)
            same_error += a[1] == :throw
        elseif a[1] == :definition
            rejected += 1
        elseif a[1] == b[1] == :value
            changed += 1
        else
            thrown += 1
        end
    end
    println(label, " 216 pairs, ", changed, " unequal values, ", thrown,
            " differences involving runtime exceptions, ", rejected,
            " rejected definitions, ", same_error, " matching exception types")
    (changed,thrown,rejected,same_error)
end

function grid()
    rows = Any[]
    extra() do group, defs, code
        @assert isempty(defs)
        @assert group == ("splat","views","frozen")[length(rows)%3+1]
        push!(rows, observe(code))
    end
    @assert length(rows) == 648
    frozen = rows[3:3:end]
    @assert compare_grid("Direct", rows[1:3:end], frozen) == (124,9,0,0)
    views = compare_grid("Views", rows[2:3:end], frozen)
    @assert views == (80,6,72,0)
end
grid()
