# two used modules export one name with two meanings; from the second one the module also gets another name
module A1; export size_of, scale, unit; size_of(x) = 1; const scale = 10; const unit = :m; end
module A2; export size_of, scale, area; size_of(x) = 2; const scale = 20; area(x) = x * x; end
module Both; using ..A1, ..A2; f() = area(3); g() = scale; h() = size_of(1); end
module U1; export ux, uy, uz; ux = 1; const uy = 2; uz() = 3; end
module U2; export ux, uy, uz; ux = 10; const uy = 2; uz() = 30; end
module U3; using ..U1, ..U2; end
t001() = Both.f()
t002() = try Both.g() catch e; (:UndefVarError, e.var) end
t003() = (U3.uy, isdefined(U3, :ux), isdefined(U3, :uz))
t004() = try U3.ux catch e; (:UndefVarError, e.var) end
t005() = try Base.invokelatest(getglobal(U3, :uz)) catch e; (:UndefVarError, e.var) end
