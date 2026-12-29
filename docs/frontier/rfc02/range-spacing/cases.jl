# Use integer coordinates in units of 1/32. Inspect the actual Float64 outputs.
@assert VERSION == v"1.14.0-rc2"
function sweep()
    admitted = ties = 0
    for a in (0,2^52,2^53), h in 1:16
        r = range(Float64(a),step=Float64(h),length=65)
        for i in 1:64
            x = a + (i-1)*h
            y = x + h
            X,Y = Int(r[i]),Int(r[i+1])
            @assert abs(X-x) <= 1 && abs(Y-y) <= 1
            if 32h > 128
                @assert X < Y
                admitted += 1
            else
                ties += X == Y
            end
        end
    end
    @assert admitted == 2304 && ties > 0
    println(admitted," certified pairs, ",ties," ties outside the guard")
end
sweep()
