// SEC-07: never feed raw user input into a MongoDB $regex.
export function escapeRegex(value: string): string {
  return value.replace(/[.*+?^${}()|[\]\\]/g, "\\$&");
}

export function containsRegex(value: string): RegExp {
  return new RegExp(escapeRegex(value), "i");
}
