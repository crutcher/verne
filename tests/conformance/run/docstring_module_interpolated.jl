# An interpolated docstring on a module (#2828): rc1's `Docs.moduledoc` evaluates its parts at the end
# of the module's body, in the module, so they see its names, after its other statements ran.
"""doc $(g())"""
module N
g() = (println("in N"); 2)
println("body")
end
println(N.g())
