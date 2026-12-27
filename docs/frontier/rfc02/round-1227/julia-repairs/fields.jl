# Compare the same audit on the original and rebuilt Julia executables.
include(joinpath(first(ARGS), "test", "type_properties.jl"))
let r = TypeProperties.scan()
    for (kind, calls) in (("type", r.definite), ("maybe", r.possible))
        for (file, line, method, field, t) in sort(calls; by=string)
            println(kind, '\t', file, ':', line, '\t', method, '\t', field, '\t', t)
        end
    end
    for m in r.failed
        println("No IR for ", m)
    end
    println("methods=", r.total, " skipped=", r.skipped, " candidates=", r.candidates,
            " failed=", length(r.failed), " type=", length(r.definite),
            " maybe=", length(r.possible), " other=", r.ordinary)
    if "--check" in ARGS
        @assert r.ordinary > 0 && isempty(r.failed) && isempty(r.definite)
    end
end
