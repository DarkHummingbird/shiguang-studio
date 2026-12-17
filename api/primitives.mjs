export const names =
  "accounts products skus works sources topics projects assets versions releases publications snapshots watch feeds alerts jobs ledger batches connections lookups evaluations scripts sheets schedules receipts experiments allocations matrices rules runs policies weeks grants rollouts journeys dialogues missions".split(
    " ",
  );
export function check(ok, message = "无权访问", status = 403) {
  if (!ok) throw Object.assign(new Error(message), { status });
}
export const valid = (ok, msg) => check(ok, msg, 422);
export const find = (arr, id) => {
  let x = arr.find((v) => v.id === id);
  check(x);
  return x;
};
export const date = () => new Date().toISOString(),
  day = () => new Date(Date.now() + 28800000).toISOString().slice(0, 10);
