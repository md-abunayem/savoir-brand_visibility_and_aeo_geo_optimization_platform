import { measureService } from "./trace.js";

export function instrumentService<T extends object>(service: T, name: string): T;
export function instrumentService<T extends object>(
  service: T | undefined,
  name: string,
): T | undefined;
export function instrumentService<T extends object>(
  service: T | undefined,
  name: string,
): T | undefined {
  if (!service) return undefined;
  return new Proxy(service, {
    get(target, property) {
      const value = Reflect.get(target, property, target);
      if (typeof value !== "function") return value;
      return (...args: unknown[]) => {
        const result = measureService(`${name}.${String(property)}`, () =>
          Reflect.apply(value, target, args),
        );
        if (
          name === "technical" &&
          property === "forOwner" &&
          result !== null &&
          typeof result === "object"
        )
          return instrumentService(result, `${name}.owner`);
        return result;
      };
    },
  });
}
