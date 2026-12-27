# Discover methods by their lowered code and formal arguments. Export
# traced methods in small groups with the definition's own writer.
include("../definition/tools/export.jl")
module VectorCalls
import Main.Export as E
const files = Set(split("abstractarray array arraymath abstractset set accumulate anyall combinatorics intfuncs tuple multidimensional reduce reducedim sort iterators"))
const fixed = Dict{Symbol,Any}(:id=>identity, :plus=>(+), :zero=>iszero, :even=>iseven, :minus=>(-),
    :lt=>isless, :push=>push!, :forward=>Base.Order.Forward, :linear=>IndexLinear(), :colon=>Colon(),
    :none=>nothing, :size=>Base.SizeUnknown(), :length=>Base.HasLength(), :el=>Base.HasEltype(),
    :int=>Int, :nowhere=>Base.Nowhere(), :quick=>Base.QuickSort, :merge=>Base.MergeSort)
const vector = :V
const integers = [:low, :high, :middle, :outside, :block]
function arguments(k, n=8, style=1)
    k === vector && return style == 1 ? collect(1:n) : style == 2 ? fill(2,n) : collect(n:-1:1)
    k === :low && return 1
    k === :high && return n
    k === :middle && return n ÷ 2
    k === :outside && return 0
    k === :block && return 1024
    fixed[k]
end

# Equal vectors let comparisons reach the end. Try both polarities for
# predicates. Bounds and offsets refer to vectors of the same length.
function options(x, slots, i)
    x in (:A,:B,:C,:a,:b,:c,:v,:w,:abc,:dest,:src,:itr,:iter,:ins,:res,:I,:X,:region,:inds,
          :R,:Rval,:Rind,:xs,:t,:cont,:Av) && return x == :a && :o in slots ? [:quick,:merge] : [:V]
    x == :x && return i == 1 || :off in slots || :I in slots ? [:V] : [:outside]
    x == :f && return :op in slots ? [:id] : :pred in slots ? [:push] : :B in slots ? [:plus] : :dest in slots ? [:id] : [:zero,:even]
    x in (:testf,:pred) && return [:zero]
    x == :new && return [:minus]
    x == :op && return :Rind in slots ? [:lt] : [:plus]
    x in (:o,:order) && return [:forward]
    x in (:deststyle,:srcstyle) && return [:linear]
    x in (:dstart,:sstart,:off,:before,:stride,:i,:i1,:dim,:dims,:ilo,:lo,:ifirst,:minval,:s,:nt,:v1) && return [:low]
    x == :start && return [:low,:high]
    x in (:n,:stop,:hi,:ihi,:ilast,:after,:count,:rangelen) && return [:high]
    x in (:st,:delta) && return [:middle]
    x == :blksize && return [:block]
    x == :init && return [:low,:none]
    x == :t0 && return [:none]
    x == :dltd && return [:nowhere]
    x == :isz && return [:size]
    x == Symbol("#unused#") && return [:colon,:linear,:length,:size,:int,:el]
    Symbol[]
end

backward(s,i) = (s isa Core.GotoNode && s.label <= i) || (s isa Core.GotoIfNot && s.dest <= i)
function candidates()
    seen = Set{Method}()
    rows = Any[]
    for mod in (Base, Base.Sort, Base.Iterators), n in sort!(names(mod; all=true, imported=true))
        isdefined(mod,n) && !Base.isdeprecated(mod,n) && !startswith(string(n),"#") || continue
        f = getglobal(mod,n)
        f isa Function || continue
        for m in methods(f)
            m in seen && continue
            push!(seen,m)
            m.module in (Base, Base.Sort, Base.Iterators) || continue
            first(splitext(basename(string(m.file)))) in files || continue
            2 <= m.nargs <= 8 && !isdefined(m,:generator) || continue
            info = Base.uncompressed_ir(m)
            any(backward(s,i) for (i,s) in enumerate(info.code)) || continue
            slots = info.slotnames[2:m.nargs]
            slots == [:a,:x] && continue  # factors must exceed one
            slots == [:t] && continue     # tuple type, not a collection
            :inds in slots && :I in slots && continue  # needs a tuple of axes
            for ks in Iterators.product((options(x,slots,i) for (i,x) in enumerate(slots))...)
                vector in ks || continue
                tt = Tuple{map(k -> Core.Typeof(arguments(k)), ks)...}
                hasmethod(f,tt) && which(f,tt) === m || continue
                push!(rows, (;f,m,ks))
            end
        end
    end
    rows
end

function build(dir, group, rows)
    label = "Vec" * string(group)
    E.plain_streams()
    E.begin_the_world()
    E.begin_with_the_known()
    programs = E.Program[]
    tickets = []
    # Repeated small indices and a permutation exercise different arms.
    for (;f,m,ks) in rows
        println(m, " ", ks)
        flush(stdout)
        tried = E.Program[]
        for style in 1:2
            p = E.Program(f, () -> Any[arguments(k,8,style) for k in ks])
            E.try_out!(p)
            if isempty(p.why)
                push!(tried, p)
                push!(programs, p)
            else
                println("  omitted ", p.why)
            end
        end
        push!(tickets,(;m,ks,tried))
    end
    E.settle!(programs)
    filter!(p -> isempty(p.why), programs)
    constants = Any[]
    open(joinpath(dir, label * ".tsv"), "w") do io
        for (;m,ks,tried) in tickets
            any(p -> isempty(p.why), tried) || continue
            for k in ks
                push!(constants, E.val(get(fixed,k,0)))
            end
            println(io,E.ran(m).object,"\t",join(ks,","))
        end
    end
    g = E.gather(programs,constants)
    E.write_file(joinpath(dir,label * "Image.antt"),g, io -> nothing, io ->
        println(io, "\nabbrev pub fixed : List Val\nfixed = ", E.whole(constants)))
    println(label, " ", E.counts(g))
end
function main()
    rows = candidates()
    methods = unique(r.m for r in rows)
    if ARGS[1] == "list"
        for (;m,ks) in rows
            println(m.file, ":", m.line, " ", m.name, " ", join(ks,","))
        end
    else
        group = parse(Int,ARGS[2])
        build(ARGS[1],group,[r for r in rows if (findfirst(==(r.m),methods)-1) ÷ 16 == group])
    end
end
abspath(PROGRAM_FILE) == @__FILE__() && main()
end
