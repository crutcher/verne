# Repeated splats call Core._apply_iterate on itself (#2787).
# Lifted by: #2787
z = ((Int, Float64), (Bool,))
println(Tuple{(z...)...})
