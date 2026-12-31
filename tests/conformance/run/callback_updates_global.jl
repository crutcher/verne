# A global is read anew each time: what a callback assigns to it is seen after the call
# (manual, Scope of Variables, "Local Scope": `global` assigns the module's binding).
status = 3
function update_status()
    global status = 8
    return nothing
end

function around(action)
    before = status
    action()
    (before, status)
end

println(around(update_status))
