export class TransitionError extends Error {
  code = "INVALID_TRANSITION" as const;
  constructor(message: string) {
    super(message);
  }
}

export function assertTransition<T extends string>(from: T, to: T, allowed: readonly T[], label: string) {
  if (from === to || !allowed.includes(to)) {
    throw new TransitionError(`Invalid ${label} transition: ${from} -> ${to}`);
  }
}
