# A name census. The method module chooses the package, not the caller.
include("forms.jl")
import Dates, LinearAlgebra, Markdown, Printf, Random, REPL, Serialization, SparseArrays, Test
const libs = (Dates, LinearAlgebra, Markdown, Printf, Random, REPL, Serialization, SparseArrays, Test)
const roots = Set(first(Base.fullname(m)) for m in libs)
label(x) = sprint(show, x; context=:module => nothing)

function exported()
    fs = Dict{String,Function}()
    for lib in (Base, libs...), n in names(lib)
        isdefined(lib, n) || continue
        f = getfield(lib, n)
        f isa Function && !(f isa Core.Builtin) && !(f isa Core.IntrinsicFunction) || continue
        fs[string(parentmodule(f), ".", nameof(f))] = f
    end
    fs
end

function census(file)
    total = rows = 0
    open(file, "w") do io
        for (id, f) in sort!(collect(exported()), by=first)
            println(io, "function\t", id)
            for m in methods(f)
                total += 1
                first(Base.fullname(m.module)) in roots || continue
                rows += 1
                println(io, join((ordinary(m) ? "plain" : "other", id, label(m.sig),
                                  m.module, basename(string(m.file)), m.line), '\t'))
            end
        end
    end
    println(VERSION, " inspected ", total, " rows, kept ", rows)
end
abspath(PROGRAM_FILE) == (@__FILE__) && census(only(ARGS))
