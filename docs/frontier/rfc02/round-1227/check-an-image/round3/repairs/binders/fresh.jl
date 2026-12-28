# Read globals by name so the test does not rely on the compiled
# branch that the example is testing.
include("binders.jl")
function binder(name)
    x = getglobal(Main, name)
    t = x isa Union ? only(t for t in Base.uniontypes(x) if t isa UnionAll) : x
    getfield(t, :var)
end
@assert A === B && C === D
facts = [binder(:A) === binder(:Alias), binder(:A) === binder(:B),
         binder(:A) === binder(:C), binder(:B) === binder(:D), binder(:C) === binder(:D),
         binder(:B) === AV, binder(:A) === AV]
@assert facts == Bool[1, 0, 1, 1, 0, 0, 1]
println(join(Int.(facts), " ∷ "), " ∷ []")
println(stderr, "Compiled calls ", (t001(), t002()))
