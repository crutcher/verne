# A QuoteNode is immutable (#1446).
q = QuoteNode(1)
setfield!(q, :value, 2)
