// Search with fixed-point integers. Truncation in this file affects
// which inequalities we try. Only the checker can establish them.
import {strict as assert} from "node:assert"
const unit = 10n ** 50n
const abs = (a:bigint) => a < 0n ? -a : a
const mul = (a:bigint, b:bigint) => a*b/unit
const ceil = (a:bigint, b:bigint) => (a+b-1n)/b
const bill = (a:bigint) => ceil(a, unit/10n**21n)
const loss = (a:bigint) => ceil(a, 2n**53n) + 1n

function rational(hex:string) {
    const w = BigInt(hex)
    let n = w % (2n**52n) + 2n**52n
    let d = 2n**(1075n-w/(2n**52n))
    while (n%2n===0n && d>1n) { n/=2n; d/=2n }
    return {n,d, value:n*unit/d}
}

// Find the smallest common integer margin around floor(10^21 (H+L)).
// Compare 256th powers so that no logarithm library is trusted.
function enclose(words:string) {
    const raw = words.match(/0x[0-9a-f]{16}/g)!
    assert.equal(raw.length,256)
    const scale = 10n**21n, raised = scale**256n
    let width=1n, worst=0
    raw.forEach((word,j)=>{
        const w=BigInt(word)
        const hi=rational(String(0x3ff0000000000000n | w & 0xfffffffffffffn))
        const lo=rational(String(0x3c00000000000000n | w>>8n))
        const n=scale*(hi.n*lo.d+lo.n*hi.d)/(lo.d*hi.d)
        const goal=raised<<BigInt(j)
        const fits=(d:bigint)=>(n-d)**256n<goal && goal<(n+d)**256n
        if(fits(width)) return
        worst=j
        let left=width
        while(!fits(width)) {width*=2n; assert(width<scale)}
        while(left+1n<width){
            const mid=(left+width)/2n
            if(fits(mid)) width=mid
            else left=mid
        }
    })
    console.log("Integer bracket radius",String(width),"set by row",worst)
    return width+1n
}

export function propose(graph:string, words:string) {
    const literals = (i:number) => [...graph.split("let v"+i+" = ")[1].split(" in")[0]
        .matchAll(/0x[0-9a-f]{16}/g)].map(m=>m[0])
    const inverse = rational(literals(1)[0]).value
    const mag = (i:number)=>BigInt(literals(i)[0]) & ((1n<<63n)-1n)
    const high = rational(String(mag(5))).value
    const low = mag(6)===0n ? 0n : rational(String(mag(6))).value
    const binary = inverse===256n*unit
    assert(binary ? high===unit/256n && low===0n : low>0n)
    const bits = [...literals(18),...literals(19),...literals(20)].reverse()
    assert.equal(bits.length,4)
    const coeff = bits.map(rational)
    // Index and LogStep give the integer error, index limit, and log bracket.
    const maxX=ceil(rational(String(mag(35))).value,unit)
    const near=500000001n*unit/1000000000n
    const rad=mul(near,high)+maxX*abs(unit-mul(inverse,high))
    const radius=ceil(rad+3n*loss(rad)+loss(275521n*low),unit/10n**12n)
    const h=radius*(unit/10n**12n)
    const l = binary ? 256n*(11908177887n*unit/4398046511104n +
        1253299021052141n*unit/19807040628566084398385987584n) : unit
    const z=mul(h,l)
    const residual=bill(binary ? loss(h) : 2n*loss(h)+loss(unit/50000000n))
    const reduction=ceil(residual*l+(275521n+(binary?256n*maxX:0n))*(unit/10n**7n),unit)
    // Remove the fifth Chebyshev polynomial, then bound the leftover
    // coefficients separately. The last entry is the Taylor remainder.
    let u = unit, t = unit
    const errors:bigint[] = []
    for (let i=1; i<=6; i++) {
        u=mul(u,h); t=mul(t,z)/BigInt(i)
        errors.push(i<=4 ? mul(coeff[i-1].value,u)-t : -t)
    }
    const wave = errors[4]/16n
    errors[0]-=5n*wave; errors[2]+=20n*wave
    const approx = bill(errors.slice(0,4).reduce((a,b)=>a+abs(b),abs(wave)))
    const tail = bill(2n*abs(errors[5]))
    // Majorize the split Horner sequence. Products and sums pay
    // separately. Propagate each error through the remaining multiplies.
    let size=coeff[3].value, err=0n
    for (let i=2; i>=-1; --i) {
        const p=mul(h,size)
        size=p+loss(p); err=mul(h,err)+loss(p)
        if (i>=0) {size+=coeff[i].value; err+=loss(size); size+=loss(size)}
    }
    const rounding=bill(err)
    const kernel=approx+tail+rounding
    const local=kernel+ceil(reduction*1002n,1000n)
    // Restore uses |g| <= .001356, |E-1| <= .001357, |L| <= 223e-18.
    // The correction can split, so pay for both rounded operations.
    const table=enclose(words)
    const last=bill(loss(2712n*unit/1000000n)+loss(2713n*unit/1000000n))
    const omitted=ceil(223000n*1357n,1000000n)
    const total=ceil((local+ceil(table*1001357n,1000000n)+last+omitted)*1003n,1000n)
    // Ordinary rounding costs half a step. Gradual rounding adds a
    // second half, after the first error was divided by at least two.
    const normal=50000n+ceil(total*(1n<<53n),10n**16n)
    const gradual=50000n+ceil(normal,2n)
    console.log({radius,residual,reduction,approx,tail,rounding,kernel,local,table,last,omitted,total,normal,gradual})
    return {binary,radius,residual,reduction,approx,tail,rounding,kernel,local,table,last,total,normal,gradual,bits,coeff}
}
