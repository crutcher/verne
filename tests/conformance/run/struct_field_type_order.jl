# A struct's field types are read top to bottom, a bare name before a later curly's (#1614).
print(1)
struct P
    x::First
    y::Tuple{Second}
end
