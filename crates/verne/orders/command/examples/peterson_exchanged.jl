# Peterson's lock with the first two lines of each task exchanged, which breaks it.
mutable struct L
    a::Bool
    b::Bool
    turn::Int64
    inside::Int64
    most::Int64
end
const l = L(false, false, 0, 0, 0)
function inside()
    l.inside = l.inside + 1
    if l.inside > l.most
        l.most = l.inside
    end
    l.inside = l.inside - 1
    0
end
function first()
    l.turn = 2
    l.a = true
    while l.b && l.turn == 2
    end
    inside()
    l.a = false
    1
end
function second()
    l.turn = 1
    l.b = true
    while l.a && l.turn == 1
    end
    inside()
    l.b = false
    1
end
const tasks = (first, second)
check() = l.most < 2
