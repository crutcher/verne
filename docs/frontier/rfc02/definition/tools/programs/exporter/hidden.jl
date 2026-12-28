# A mutable literal inside a helper, invisible to a scan of globals.
let counter = Ref(0)
    @eval function next_count()
        c = $counter
        c[] += 1
        c[]
    end
end
t001() = next_count()
