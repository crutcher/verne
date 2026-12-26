// Instrument a separate scratch build. Read the clock just before and
// after each native call, including calls during a cache miss. Print one
// total time and one row per active slot for each step or observation.
// This measures elapsed time, including interference and clock overhead.
export function timed(source:string) {
  const ops=source.match(/pub enum Native \{([^}]+)\}/)![1].split(",").map(x=>x.trim()).filter(Boolean)
  const slots=ops.map((name,i)=>"Native::"+name+" => "+String(i)+"usize,").join("\n")
  const signature=source.match(/^pub fn cached\(.*$/m)![0]
  const measured=source
    .replace(/fn (enter|measure|consult)\(/g, "fn $1(meter: &mut Vec<u64>, ")
    .replace(/(= )(enter|measure|consult)\(/g, "$1$2(meter, ")
    .replace("pub fn cached(","fn monitored(meter: &mut Vec<u64>, ")
    .replace("match native(*op, e.as_ref()) {",`
            let slot = match op { ${slots} };
            let t = Instant::now();
            let answer = native(*op, e.as_ref());
            let ns = t.elapsed().as_nanos() as u64;
            meter[slot * 3] += 1;
            if answer.is_some() { meter[slot * 3 + 1] += 1; }
            meter[slot * 3 + 2] += ns;
            match answer {`)
  return "use std::time::Instant;\n"+measured+`
fn field(out: &mut Vec<u8>, n: u64, separator: u8) {
    out.extend_from_bytes(&Nat::from_u64(n).to_text(10));
    out.push(separator);
}

${signature}
{
    let mut meter = Vec::new();
    for _i in 0..${ops.length*3} { meter.push(0); }
    let t = Instant::now();
    let result = monitored(&mut meter, fuel, code, input, bank);
    let ns = t.elapsed().as_nanos() as u64;
    let mut out = Vec::new();
    field(&mut out, ${ops.length}, 32);
    field(&mut out, 1, 32);
    field(&mut out, 0, 32);
    field(&mut out, ns, 10);
    for i in 0..${ops.length}usize {
        if meter[3 * i] > 0 {
            field(&mut out, i as u64, 32);
            field(&mut out, meter[3 * i], 32);
            field(&mut out, meter[3 * i + 1], 32);
            field(&mut out, meter[3 * i + 2], 10);
        }
    }
    std::io::write_all(2, &out);
    result
}
`
}
