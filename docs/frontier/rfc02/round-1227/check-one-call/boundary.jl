# Native observations only. Run separately from the export, on both
# releases and both compilation settings, so no proof depends on this.
include("cases.jl")

# The index always designates the first field. A conversion records its tag.
struct Point
    x::Int
end
struct First <: Integer
    tag::Int
end
Base.convert(::Type{Int32}, i::First) = (LAST[] = i.tag; Int32(1))

function lookup(n)
    LAST[] = 0
    fieldoffset(Point, First(n))
    LAST[]
end
literal() = lookup(17)

for (f, args) in (jobs..., (caught, (17,)), (lookup, (17,)), (literal, ()))
    LAST[] = 51
    answer = Base.invokelatest(f, args...)
    println(VERSION, " ", f, args, " -> ", (answer, LAST[]))
end
