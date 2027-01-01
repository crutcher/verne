# A field name a struct has not (#836).
struct P
    x::Int
    y
end
fieldtype(P, :z)
