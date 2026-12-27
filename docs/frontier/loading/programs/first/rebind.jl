baremodule M
using Base
include(path) = println("called method")
include("loaded.jl")
end
