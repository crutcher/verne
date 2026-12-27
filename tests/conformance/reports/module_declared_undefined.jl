# A name a module declared and never assigned is the module's (#2525): the hint says so.
module N
global zz
println(zz)
end
