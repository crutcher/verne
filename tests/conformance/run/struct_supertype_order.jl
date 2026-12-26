# A struct's supertype is read before the curlies in its fields' types (#1451).
print(1)
struct A <: Nope
    x::Union{AlsoNope, Int}
end
