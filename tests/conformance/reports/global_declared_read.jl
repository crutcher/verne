# A declared global with no value, read (#2525): `global w` declares `w`, and 1.14's `UndefVarError`
# says so.
global w
println(1)
w
