# From Julia's ReimportSource. Separate the two requests
# and change only the order of those requests. Retain its replacement.
function swap(early)
    m = Module(:Swap)
    Base.include_string(m, """
        module Source; const a = 1; end
        module Reexporter; end
        module ImportImport; import ..Source: a; end
    """)
    reexport() = Core.eval(Core.eval(m, :Reexporter), :(import ..Source: a))
    early && reexport()
    Core.eval(Core.eval(m, :ImportImport), :(import ..Reexporter: a))
    early || reexport()
    Base.delete_binding(Core.eval(m, :Reexporter), :a)
    Core.eval(Core.eval(m, :Reexporter), :(const a = 2))
    Core.eval(m, :(ImportImport.a))
end
results = (swap(true), swap(false))
println("Reexporter before and after client ", results)
@assert results === (2, 1)

# The two clients can share a source. Their destinations are separate
# and neither reads the other's binding while making the change.
function separate(reverse)
    m = Module(:Clients)
    Base.include_string(m, """
        module Source; const a = 1; end
        module Reexporter; import ..Source: a; end
        module ImportImport; import ..Source: a; end
        module UsingImport; using ..Source: a; end
    """)
    for client in (reverse ? (:UsingImport, :ImportImport) : (:ImportImport, :UsingImport))
        Core.eval(Core.eval(m, client), :(import ..Reexporter: a))
    end
    Base.delete_binding(Core.eval(m, :Reexporter), :a)
    Core.eval(Core.eval(m, :Reexporter), :(const a = 2))
    Core.eval(m, :((ImportImport.a, UsingImport.a)))
end
clients = (separate(false), separate(true))
println("Independent clients ", clients)
@assert clients === ((2,2), (2,2))
