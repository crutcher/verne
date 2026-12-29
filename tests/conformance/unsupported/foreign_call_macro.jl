# `@ccall` expands to the `ccall` of its callee (#2083), and eval refuses the foreign call by its entry's
# name: the reference binding doesn't bind `uv_os_getpid`, a call the host answers (#2490).
# Lifted by: #2490
println(1)
println(@ccall(uv_os_getpid()::Int32) > 0)
