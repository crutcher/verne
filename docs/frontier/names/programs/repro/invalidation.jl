module A
export vx
global vx
end
using .A
module B
import ..vx
end
using .B
@eval A vx = 1
