# A failed write's `IOError` is caught as any exception is (#3371, #2416): its type, code and message are
# rc2's, and each later write fails the same way. The run ends with an error naming what was caught.
n = 0
for i in 1:3
    try
        println(i)
    catch e
        global n += e isa Base.IOError && e.code == -32 ? 1 : 0
    end
end
m = ""
try
    print("x")
catch e
    global m = string(n, " ", typeof(e), " ", e.code, " ", e.msg)
end
error(m)
