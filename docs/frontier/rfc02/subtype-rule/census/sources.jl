# Look before macro expansion as well as after method installation.
# Report other uses of >: and explicit constructors for inspection.
function inspect!(sites, review, file, x, line=0, binder=false)
    x isa Expr || return
    h = x.head
    if h === :(>:)
        if binder || length(x.args) == 1
            key = (file,line)
            @assert !haskey(sites,key)
            sites[key] = binder ? "where" : "anonymous"
        else
            push!(review, (file,line,"comparison"))
        end
    elseif h === :comparison && count(a->a in (:(<:),:(>:)), x.args) >= 2
        push!(review, (file,line,"chained"))
    elseif h === :call && length(x.args) >= 4 && x.args[1] in (:TypeVar,:_typevar)
        push!(review, (file,line,"constructor"))
    elseif h === :error || h === :incomplete
        error("Parse failed at $file line $line")
    end
    for (i,a) in enumerate(x.args)
        if a isa LineNumberNode
            line = a.line
        else
            inspect!(sites, review, file, a, line, h === :where && i > 1)
        end
    end
end

function audit(table)
    total = 0
    sites = Dict{Tuple{String,Int},String}()
    review = Tuple{String,Int,String}[]
    base = joinpath(Sys.BINDIR, Base.DATAROOTDIR, "julia", "base")
    for (group,root) in (("base",base), ("stdlib",Sys.STDLIB))
        for (folder,dirs,files) in walkdir(root)
            filter!(d -> d != "test", dirs)
            for f in files
                endswith(f,".jl") || continue
                path = joinpath(folder,f)
                name = joinpath(group,relpath(path,root))
                total += 1
                # Base opts into the 1.14 syntax for wrapping arithmetic.
                tree = Meta.parseall(read(path,String); filename=name, mod=Base)
                inspect!(sites, review, name, tree)
            end
        end
    end
    stored = Dict{Tuple{String,Int},Int}()
    for row in eachline(table)
        fields = split(row,'\t')
        length(fields) == 7 || continue
        @assert fields[1] == "Base"
        key = (joinpath("base",fields[4]),parse(Int,fields[5]))
        stored[key] = get(stored,key,0) + 1
    end
    @assert keys(sites) == keys(stored)
    println("files ",total," sites ",length(sites)," methods ",sum(values(stored)))
    for key in sort!(collect(keys(sites)))
        println(join((key..., sites[key], stored[key]),'\t'))
    end
    foreach(row -> println(join(row,'\t')), sort!(review))
end
audit(only(ARGS))
