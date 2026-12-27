module M
(h::Base.IncludeInto)(path::String) = println("specific method")
include("loaded.jl")
end
