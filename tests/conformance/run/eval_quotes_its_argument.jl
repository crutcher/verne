# `@eval` quotes its argument (#4016): what that defines or assigns is no local of the function around it.
# Without `@eval` it is one. The calls of `@eval` here aren't reached.
pick(x) = 1
function quoted()
    if false
        @eval pick(x::Int) = 2
    end
    pick(1)
end
println(quoted())

function plain()
    if false
        pick(x::Int) = 2
    end
    try
        pick(1)
    catch
        "undefined"
    end
end
println(plain())

const count = 3
function assigned(m)
    if false
        Base.@eval m count = 4
        @eval begin
            count += 1
            struct T end
        end
    end
    count
end
println(assigned(Main))

# What `$` splices in is the function's own code, so this `y` is a local; in a quote inside it isn't.
y = 5
function spliced()
    if false
        @eval z = $(y = 6)
    end
    try
        y
    catch
        "undefined"
    end
end
println(spliced())
function nested()
    if false
        @eval z = :(y = $x)
    end
    y
end
println(nested())
