# A macro receives the unevaluated call and can inspect its head.
# Also needs expression and QuoteNode values under #1446.
# Lifted by: #1448
macro kind(e)
    QuoteNode(e.head)
end
println(@kind(1 + 2))
