# Compare the same local renaming under three other binders. Each fresh
# module defines just one method and calls it with a Float64 keyword.
module AnnotationForms
function probe(fn, name)
    annotation = fn(name)
    try
        return Core.eval(Module(), quote
            f(x::($annotation)=1; k::T) where T = (x, k, T)
            f(k=2.0)
        end)
    catch e
        e isa UndefVarError && e.var === :T || rethrow()
        return :unbound
    end
end

for (kind, fn) in ((:lambda, n -> :(($n -> $n)(Int))),
                   (:comprehension, n -> :(only([$n for $n in (Int,)]))),
                   (:generator, n -> :(only($n for $n in (Int,)))))
    control = probe(fn, :U)
    renamed = probe(fn, :T)
    println(kind, " control ", control, " renamed ", renamed)
    @assert control === (1, 2.0, Float64)
    "--check" in ARGS && @assert control === renamed
end
end
