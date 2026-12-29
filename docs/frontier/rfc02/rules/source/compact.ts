// Measure the same declarations under a smaller, fixed library.
export const trials:Record<string,string>={
  book:"tuple_of_a_type|datatype_method|div_and_slash|sum_grouping|false_times_infinity",
  cases:"tuple.*",
};
export function inTrial(group:string, slug:string) {
  const test=trials[group];
  return test!==undefined && new RegExp("^(?:"+test+")$").test(slug);
}
