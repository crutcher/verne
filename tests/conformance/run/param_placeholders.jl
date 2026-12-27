# Parameters named only with underscores (#1055): each is rc1's placeholder, which names nothing, so several may be
# written. A method that passes one on (a default's, a keyword method's) passes the right one
# (test/syntax.jl:2997 to :2999).
println((function f(_, _); 2; end)(0, 0))
println((function g(_, _=1); 2; end)(0, 0))
println((function h(_, _; kw1=2); kw1; end)(0, 0))
two(__, __) = 3
println(two(1, 2))
typed(_::Int, _::String; k = 4) = k
println(typed(1, "a"))
defaults(x, _ = 2, _ = 3) = x
println(defaults(1))
println(defaults(1, 5))
rest(_, _...; k = 5) = k
println(rest(1, 2, 3))
anon = (_, _) -> 6
println(anon(1, 2))
struct Caller end
(c::Caller)(_, _) = 7
println(Caller()(1, 2))
