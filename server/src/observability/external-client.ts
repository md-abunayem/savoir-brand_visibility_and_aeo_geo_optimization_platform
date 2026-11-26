import type { Logger } from "pino";
import { measureExternal } from "./trace.js";

export function instrumentExternalClient<T extends object>(
  client: T,
  provider: string,
  logger?: Logger,
): T {
  return new Proxy(client, {
    get(target, property) {
      const value = Reflect.get(target, property, target);
      if (property !== "send" || typeof value !== "function")
        return typeof value === "function" ? value.bind(target) : value;
      return (...args: unknown[]) => {
        const command = args[0];
        const constructor =
          command && typeof command === "object" && "constructor" in command
            ? command.constructor
            : undefined;
        const commandName =
          typeof constructor === "function"
            ? constructor.name.replace(/Command$/u, "")
            : "operation";
        const operation = /^[A-Za-z0-9_]{1,64}$/u.test(commandName) ? commandName : "operation";
        return measureExternal(
          provider,
          operation,
          () => Reflect.apply(value, target, args),
          logger,
        );
      };
    },
  }) as T;
}
