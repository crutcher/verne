# A thrown instance of a type Main sees by name through `using` (#2844): the report shows it bare.
module A
export S
struct S
    x
end
end
using .A
throw(S(1))
