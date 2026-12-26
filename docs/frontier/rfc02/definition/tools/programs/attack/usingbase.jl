# a used module exports a name that Base exports too; without a qualified use it's an UndefVarError in Julia
module Geometry; export length, area; length(x) = :mine; area(x) = x * x; end
module App; using ..Geometry; f() = area(3); g() = length; h() = length([1, 2]); end
t001() = App.f()
t002() = try App.g() catch e; (:UndefVarError, e.var) end
t003() = try (App.g() === Geometry.length, App.g() === Base.length) catch e; (:UndefVarError, e.var) end
t004() = try App.h() catch e; (:UndefVarError, e.var) end
t005() = (Geometry.length([1, 2]), length([1, 2]), isdefined(App, :length))
