# Methods in a module that assign its globals (#2525, #2910): each name is declared there, takes a value from
# the method, and is then assigned through the module too. None is Main's.
module N
f() = (global y = 2)
g(x) = (global z = x; z + 1)
h() = (global w; w = 3)
c = 0
bump() = (global c += 1)
end
println(N.f(), " ", N.g(4), " ", N.h(), " ", N.y, " ", N.z, " ", N.w)
N.y = 7
println(N.y, " ", N.f(), " ", N.y)
N.bump()
N.bump()
println(N.c, " ", isdefined(Main, :y), " ", isdefined(Main, :c))
