/** Converts Prisma records (Dates) into JSON-safe props for client components. */
export function serialize<T>(value: T): import("./serialize").Serialized<T> {
  return JSON.parse(JSON.stringify(value));
}

export type Serialized<T> = T extends Date ? string
  : T extends Array<infer U> ? Serialized<U>[]
  : T extends object ? { [K in keyof T]: Serialized<T[K]> }
  : T;
