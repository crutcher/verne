# Print the packed data for the independent formula. No exp10 call.
VERSION == v"1.14.0-rc1" || error("use rc1")
t = Base.Math.J_TABLE
@assert length(t) == 256
println("-- Packed words from special/exp.jl. Regenerate with lot/table.jl.")
println("from Prim.Native.Nat use ℕ")
println("from std.List use List, [], ◌∷◌\n")
println("abbrev pub table : List ℕ")
println("table = [")
for j in 1:4:256
    println("  ", join(t[j:j+3], ", "), j == 253 ? " ]" : ",")
end
