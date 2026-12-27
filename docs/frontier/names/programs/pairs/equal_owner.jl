# Agreement on a value need not identify a unique source binding.
module A
export vx
const vx = 7
end
module B
export vx
const vx = 7
end
module C
using ..A, ..B
end
Base.binding_module(C, :vx)
