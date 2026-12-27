baremodule P; export +; const (+) = 1; end
using .P
isdefined(@__MODULE__, :+)
