// Start with 0 through 5,000 and a seeded sample without replacement.
// Then fill in every gap, including termination and one move beyond.
export function budgets(end:number, loop:boolean) {
  if (!loop) return Array.from({length:end+2},(_,i)=>i);
  if (end<=5201) throw Error("too few distinct larger stops");
  let seed=20261227;
  const selected=new Set<number>();
  while (selected.size < 200) {
    seed=(Math.imul(1664525,seed)+1013904223)>>>0;
    selected.add(5001+Math.floor((end-5001)*(seed/4294967296)));
  }
  const order = [...Array.from({length:5001},(_,i)=>i),...selected];
  for(let b=5001;b<=end+1;b++) if(!selected.has(b)) order.push(b);
  return order;
}
