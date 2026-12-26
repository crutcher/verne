# A global a method's assignment declared, assigned through Main before any call (#2525).
function f()
    global q = 1
end
Main.q = 5
println(q)
