# as usingbase.jl, but here App also takes a name from Base (`+`), or not
module Geometry; export length, area; length(x) = :mine; area(x) = x * x; end
module App; using ..Geometry; f() = area(3); h() = length([1, 2]); end
module App2; using ..Geometry; f() = area(3) + 1; h() = length([1, 2]); end
t001() = (App.f(), App2.f())
t002() = try App.h() catch e; (:UndefVarError, e.var) end
t003() = try App2.h() catch e; (:UndefVarError, e.var) end
