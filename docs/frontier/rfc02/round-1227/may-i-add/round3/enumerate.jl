# Independent finite search. A client wins only when its whole signature
# is below each matching row. Try all possible client rows, even ones that
# mention both of the new leaves or constrain the other argument.
include("check.jl")
struct Counted <: Integer end
struct Token end
# Now ignore ownership. Compute the two winners with each possible extra
# client method, and also with none. A changed winner still counts as success.
function resolved(rows, call)
    for winner in rows
        if call <: winner && all(s -> !(call <: s) || winner <: s, rows)
            return true
        end
    end
    false
end
function creates_ambiguity(old, r, choices, calls)
    for extra in (nothing, choices...)
        (extra === r || extra in old) && continue
        prior = isnothing(extra) ? old : [old; extra]
        later = [prior; r]
        for x in calls
            if resolved(prior, x) && !resolved(later, x)
                return true
            end
        end
    end
    false
end

function trial()
    library = [Any, Integer, String]
    domain = [Counted, Token, String]
    names = [library; Counted; Token]
    pairs(ts) = [Tuple{x,y} for x in ts for y in ts]
    choices = pairs(library)
    owned = filter(t -> any(u -> u in (Counted, Token), t.parameters), pairs(names))
    tested = failures = 0
    for r in choices
        rest = setdiff(choices, [r])
        q = Tuple{map(t -> t == Any ? Token : t == Integer ? Counted : t, r.parameters)...}
        for mask in 0:255
            old = [t for (i,t) in enumerate(rest) if !iszero(mask & (1 << (i-1)))]
            rows = filter(t -> q <: t, old)
            witness = Edit.candidate(r, q, rows, true)
            loses(x, w) = x <: w && x <: r && all(t -> !(x <: t) || w <: t, old) && !(w <: r)
            found = any(loses(x, w) for x in pairs(domain) for w in owned)
            @assert found == (witness !== nothing)
            @assert creates_ambiguity(old, r, pairs(names), pairs(domain)) == found
            if found
                @assert witness in owned && loses(q, witness)
                failures += 1
            end
            tested += 1
        end
    end
    @assert !Edit.plain(DataType) && !Edit.plain(Type{Token})
    println(tested, " owned and unrestricted comparisons agree, ", failures, " losses")
end
trial()
