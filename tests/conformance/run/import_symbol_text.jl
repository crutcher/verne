# Importing A shortens its type name. The same letters inside a symbol stay as written (#3606).
module M; struct A end; end
import .M: A
println(Val{Symbol("Main.M.A")})
println(Val{Symbol("Main.M.A")}())
println(Tuple{A, Val{Symbol("Main.M.A \" Main.M.A")}, A})
println(Tuple{Val{Symbol("Main.M.A\\")}, A, Val{'"'}, A, Val{'\''}, A})
# An apostrophe can belong to a bare operator. It does not start a character.
println(Tuple{Val{Symbol("+′'")}, A})
println(Tuple{NamedTuple{(Symbol("+′'"),)}, A})
