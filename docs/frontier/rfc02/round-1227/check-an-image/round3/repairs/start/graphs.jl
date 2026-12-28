# Exercise the snapshot in isolation. None of the following changes
# should look like the state that preceded it.
include(ARGS[1])

module Graph
struct Left
    n::Int
end
struct Right
    n::Int
end
const box = Ref{Any}(Left(0))
const edge = Ref{Any}(nothing)
const target = Ref(7)
const other = Ref(7)
const blank = Ref{Any}()
const cycle = Ref{Any}(nothing)
edge[] = target
cycle[] = cycle
counter = 1
end

function changed(f, names...)
    roots = [(Graph, n) for n in names]
    before = Export.snapshot(roots)
    @assert Export.same(before, Export.snapshot(roots))
    f()
    @assert !Export.same(before, Export.snapshot(roots))
end

function probes()
    Export.begin_the_world()
    roots = Export.setup_roots()
    for n in (:box, :edge, :target, :other, :blank, :cycle, :counter)
        @assert (Graph, n) in roots
    end
    changed(() -> Graph.box[] = Graph.Right(0), :box)
    changed(() -> Graph.edge[] = 2, :edge, :target)
    changed(() -> Graph.blank[] = nothing, :blank)
    changed(() -> Graph.cycle[] = Graph.edge, :cycle)
    Graph.edge[] = Graph.target
    changed(() -> Graph.edge[] = Graph.other, :edge, :target)
    changed(() -> Graph.edge[] = Ref(7), :edge)
    changed(() -> setglobal!(Graph, :counter, 2), :counter)
    println("Detected type, edge, assignment, cycle, alias, identity and scalar changes.")
end
probes()
