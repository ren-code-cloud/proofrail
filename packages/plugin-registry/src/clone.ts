function deepFreeze<T>(value: T): T {
  if (value !== null && typeof value === "object") {
    for (const nested of Object.values(value)) {
      deepFreeze(nested);
    }
    Object.freeze(value);
  }
  return value;
}

export function frozenClone<T>(value: T): T {
  return deepFreeze(structuredClone(value));
}

export function deepClone<T>(value: T): T {
  return structuredClone(value);
}
