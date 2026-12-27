module T
const K = 1
macro readk()
    K
end
macro change()
    Core.eval(__module__, :(const K = 2))
    observation = :(println(@readk, "/", K))
    esc(Expr(:toplevel, observation, observation))
end
@change
end
