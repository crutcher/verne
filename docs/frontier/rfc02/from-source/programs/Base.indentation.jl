# Julia 1.14.0-rc1 · MIT · https://julialang.org/license
# D0937 is one program asking for Base.indentation.
# which on the original calls selected strings/io.jl:723.

# base/strings/io.jl:723-735
function indentation(str::AbstractString; tabwidth=8)
    count = 0
    for ch in str
        if ch == ' '
            count += 1
        elseif ch == '\t'
            count = div(count + tabwidth, tabwidth) * tabwidth
        else
            return count, false
        end
    end
    count, true
end

# Calls
println(indentation(""))
println(indentation(" "))
println(indentation("a"))
println(indentation("  a"))
println(indentation("\tb"))
println(indentation(" \t"))
