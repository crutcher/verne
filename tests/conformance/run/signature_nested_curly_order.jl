# Inside a curly, a bare name is read before a later inner curly's (#1451, #1614).
print(1)
f(a::Tuple{One, Union{Two, Int}}, b::Three) = a
