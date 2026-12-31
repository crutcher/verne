# Julia catches the failed update of a scalar. A missing feature cannot be caught (#2706).
# Lifted by: #2093
try
    x = 1
    x .+= 3
catch
    println("caught")
end
