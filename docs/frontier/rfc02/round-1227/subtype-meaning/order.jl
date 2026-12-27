# Check a witness for every changed result, including every component
# printed by a pair. See README.md for why dependent bounds need a control.
include("given/generators/paths.jl")

const methods_by_head = Dict{String,Function}()
function install(head)
    get!(methods_by_head, head) do
        name = "testorder" * string(length(methods_by_head))
        Core.eval(Main, Meta.parse(name * head))
    end
end

signature(f) = Base.tuple_type_tail(only(methods(f)).sig)
function inputs(source)
    head, args = split(source[2:end-1], "; println(p")
    head, Core.eval(Main, Meta.parse("tuple" * args))
end

# Probe the complete method. A wrong error, name or scope fails the check.
function check_order(family, source, result, fresh)
    head, args = inputs(source)
    f = install(head)
    before, rest = split(head, " where {")
    group, body = split(rest, "} = ")
    if family == "dependent"
        @assert group == "S,T>:S" && body == "T"
        @assert all(x -> !(x isa Type), args)
        # T>:S has no leaf lower bound. Moving T first by itself can
        # introduce a diagonal. Keep it non-diagonal in BOTH controls.
        control = replace(before, "x2::T" => "x2::Union{Type{T},T}")
        same = install(control * " where {S,T>:S} = T")
        alternate = control * " where {T,S<:T} = T"
        other = install(alternate)
        @assert signature(f) == signature(same) == signature(other)
        @assert slot(same, args, "T") === :undefined
        @assert string(Union{typeof.(args)...}) == result
        lost = "T"
    else
        # In a pair the outer slot is read first. An inner slot can
        # be lost when that outer diagonal fails. Keep the return order.
        lost = startswith(body, "(") ? string(body[end-1]) : body
        bounds = split(group, ",")
        @assert !startswith(first(bounds), lost)
        sort!(bounds, by = b -> !startswith(b, lost))
        alternate = before * " where {" * join(bounds, ",") * "} = " * body
        other = install(alternate)
        @assert signature(f) == signature(other)
    end
    fresh || @assert slot(f, args, lost) === :undefined
    @assert string(Base.invokelatest(other, args...)) == result
    alternate, lost
end

function verify(label, sets)
    counts = Dict{String,Int}()
    for set in sets
        prefix = joinpath(ENV["EVAL_WORK"], "paths-$set")
        inputs_saved = readlines(prefix * ".tsv")
        outputs = readlines(prefix * "." * label)
        @assert length(outputs) == length(inputs_saved)
        open(prefix * "." * label * ".witnesses", "w") do io
            for (i,row) in enumerate(outputs)
                @assert startswith(row,inputs_saved[i] * "\t")
                family,source,rule,_,observed,rc,got,category,_,_ = split(row,'\t')
                got in ("refused", rc) && continue
                @assert category == "variant" && rc == "undefined"
                @assert replace(rule,r"^\((.*),\)$" => s"\1") == got
                alternate,lost = check_order(family,source,got,set == "new")
                if set == "new"
                    @assert observed == "missing " * lost
                end
                println(io,join((i,family,lost,source,got,alternate),'\t'))
                counts[family] = get(counts,family,0) + 1
            end
        end
    end
    println("order witnesses ", sort(collect(counts)), " total ",sum(values(counts)))
end

abspath(PROGRAM_FILE) == @__FILE__() && verify(first(ARGS),ARGS[2:end])
