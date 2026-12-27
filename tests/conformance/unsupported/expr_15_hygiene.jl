# A macro temporary leaves a caller variable with the same name intact.
# Also needs quote interpolation under #1447.
# Lifted by: #1448
macro plusone(e)
    quote
        tmp = $(esc(e))
        tmp + 1
    end
end
function keep(tmp)
    y = @plusone(tmp * 2)
    println((y, tmp))
end
keep(5)
