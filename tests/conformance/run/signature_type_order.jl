# A signature's types are read left to right, a bare name before a later curly's (#1451, #1614).
print(1)
f(a::First, b::Union{Second, Int}, c::Tuple{Third}) = a
