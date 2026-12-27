# A path's name that isn't bound (#2354, layer 2): the module it was looked for in names it.
module M
end
using .M.Nope
