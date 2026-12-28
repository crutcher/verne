# The single-call form of the original lamp test.
const lamp = Ref(false)
flip() = (lamp[] = !lamp[])
