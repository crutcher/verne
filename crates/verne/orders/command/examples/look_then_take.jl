# A lock that looks whether it's taken, and then takes it: another task may look in between.
mutable struct L
    taken::Bool
    inside::Int64
    most::Int64
end
const l = L(false, 0, 0)
function inside()
    l.inside = l.inside + 1
    if l.inside > l.most
        l.most = l.inside
    end
    l.inside = l.inside - 1
    0
end
function work()
    while l.taken
    end
    l.taken = true
    inside()
    l.taken = false
    1
end
const tasks = (work, work)
check() = l.most < 2
