# Expression equality compares the contents of separately built calls.
# Lifted by: #1446
e = Expr(:call, :f, 1)
println((e == Expr(:call, :f, 1), e == Expr(:call, :f, 2)))
