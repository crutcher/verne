# An imported function gets a method with a static parameter: `define_where` knows no imported name yet (R1504).
# Lifted by: #1237
import Base.*
struct SI{M}
    v::Int
end
*(x::SI{M}, y::Int) where {M} = SI{M}(x.v * y)
println((SI{1}(3) * 2).v)
