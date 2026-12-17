export const Buffer = {
  from: (v) => (typeof v === "string" ? new TextEncoder().encode(v) : v),
};
