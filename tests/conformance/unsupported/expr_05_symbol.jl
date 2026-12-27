# Quoting a symbol literal gives a QuoteNode holding the symbol.
# Lifted by: #1447
q = :(:x)
println(typeof(q), " ", q.value)
