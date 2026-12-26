# Julia 1.14.0-rc1 · MIT · https://julialang.org/license
# D0498 is one program asking for istextmime.
# which on the original calls selected multimedia.jl:226.

# base/multimedia.jl:63
struct MIME{mime} end

# base/multimedia.jl:80
MIME(s) = MIME{Symbol(s)}()

# base/multimedia.jl:82
# In Main, print → Base.print.
Base.print(io::IO, ::MIME{mime}) where {mime} = print(io, mime)

# base/multimedia.jl:226
istextmime(m::MIME) = startswith(string(m), "text/")

# Calls
println(istextmime(MIME("text/plain")))
println(istextmime(MIME("image/png")))
println(istextmime(MIME("text/html")))
println(istextmime(MIME("text/")))
println(istextmime(MIME("application/octet-stream")))
