# A macro is imported and renamed with the leading at sign.
module A
macro vm()
    7
end
end
using .A: @vm as @other
println(@other)
