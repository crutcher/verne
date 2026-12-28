# Printing a QuoteNode (#1446): rc2's `show` writes `:(:x)` and `print` writes `:x`; Verne refuses it until
# the printing layer.
# Lifted by: #1446
println("before")
println(QuoteNode(:x))
