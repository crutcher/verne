# Evaluating a symbol looks it up while a QuoteNode returns it unchanged.
# Also needs QuoteNode values under #1446.
# Lifted by: #2581
x = 7
println(eval(:x), " ", eval(QuoteNode(:x)))
