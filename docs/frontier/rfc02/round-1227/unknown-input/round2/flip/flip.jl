# Each call changes a global. Two calls leave it as they found it.
const lamp = Ref(false)
flip() = (lamp[] = !lamp[])
