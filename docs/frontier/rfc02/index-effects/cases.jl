# Change the object behind the index without rebinding the generator.
@assert VERSION == v"1.14.0-rc2"
function update(save, first, last, delta)
    location = Ref(first)
    visits = Int[]
    indices = ((push!(visits, location[]); location[]) for _ in (1,))
    a = [8, 4, 6]
    if save
        args = (indices...,)
        a[args...] += (location[] = last; delta)
    else
        a[indices...] += (location[] = last; delta)
    end
    a, visits
end

function compare()
    changed = 0
    for first in 1:3, last in 1:3, delta in (1, 3, 5)
        saved, once = update(true, first, last, delta)
        direct, twice = update(false, first, last, delta)
        @assert once == [first] && twice == [first, last]
        expected = [8, 4, 6]
        value = expected[first] + delta
        expected[first] = value
        @assert saved == expected
        expected = [8, 4, 6]
        expected[last] = value
        @assert direct == expected
        changed += direct != saved
    end
    @assert changed == 18
    println("27 pairs differ in visits, ", changed, " also differ in final storage")
end
compare()
println("Direct and saved ", update(false,1,2,3), " ", update(true,1,2,3))

# A separate regression control. Check the value of the whole assignment.
unpack(a) = ((x...,) = (a...,pop!(a)))
plain(a) = (a...,pop!(a))
@assert unpack([1]) === plain([1]) === (1,)
include("grid.jl")
