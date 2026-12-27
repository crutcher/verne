# Both tolerance clauses and the feature guard in rc1 test/math.jl:781–785.
strict() = isapprox(cosc(0.14), -0.4517331883801308; rtol=1e-15)
loose() = isapprox(cosc(0.14), -0.4517331883801308; rtol=1e-14)
hw = Core.Compiler.have_fma(Float64)
println((hw, cosc(0.14), strict(), loose(), hw ? strict() : loose()))
