# Both declarations require conversion of the returned value to Float64.
@generated f(x)::Float64 = :(x + 1)
g(x)::Float64 = x + 1
println((typeof(f(1)), typeof(g(1))))

# Both branches compute x. The same conversion to Int must reject 1.5 either way.
function h(x)::Int
    if @generated
        return :(x)
    else
        return x
    end
end
try println(h(1.5)) catch e; println(typeof(e)) end
