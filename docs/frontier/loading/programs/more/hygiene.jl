module M
x = 17
macro owners()
    :(println(x, "/", $(esc(:x))))
end
end
x = 23
M.@owners
