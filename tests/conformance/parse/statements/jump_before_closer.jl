while true
    try break catch e; return e end
    try continue finally end
    try return catch end
    if x break elseif y continue else return end
    (break)
    break, 1
    f(continue)
    x && break
end
