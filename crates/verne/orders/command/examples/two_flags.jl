# A lock of two flags and no turn: both tasks may wait for ever.
mutable struct L
    a::Bool
    b::Bool
    most::Int64
end
const l = L(false, false, 0)
function first()
    l.a = true
    while l.b
    end
    l.most = l.most + 1
    l.a = false
    1
end
function second()
    l.b = true
    while l.a
    end
    l.most = l.most + 1
    l.b = false
    1
end
const tasks = (first, second)
check() = l.most == 2
