# A method's static parameter declared `local` in its body is a syntax error from lowering (#1519),
# after what runs before.
println(1)
function f(x::T) where T
    local T
    x
end
