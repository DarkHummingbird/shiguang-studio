export function sevenDay(snapshots, id) {
  return snapshots
    .filter(
      (x) =>
        x.publication === id &&
        x.window === "7d" &&
        x.flow === "自然" &&
        !x.withdrawn,
    )
    .sort((a, b) => {
      let order = ["模拟平台", "人工", "CSV"];
      return (
        (order.indexOf(a.source) < 0 ? 3 : order.indexOf(a.source)) -
          (order.indexOf(b.source) < 0 ? 3 : order.indexOf(b.source)) ||
        b.revision - a.revision
      );
    })[0];
}
export function hypothesis(p, snap) {
  let rate = snap.values.clicks / snap.values.exposure,
    low =
      rate <
      (p.goal === "商品点击率" && p.threshold != null
        ? p.threshold / 10000
        : 0.04);
  return {
    snapshot: snap.id,
    revision: snap.revision,
    rate,
    source: snap.source,
    variable: low
      ? p.parts?.[0]?.asset !== p.fact?.image && p.fact?.image
        ? "首镜商品图"
        : "首句文案"
      : "结尾引导",
    hypothesis: low
      ? p.parts?.[0]?.asset !== p.fact?.image && p.fact?.image
        ? "保持时长和文案，将商品首次露出提前至首镜，观察点击率"
        : "保留首镜画面和时长，只改开场提问，观察点击率"
      : "保持时长与商品出场时机，只改结尾引导，观察点击成交率",
  };
}
