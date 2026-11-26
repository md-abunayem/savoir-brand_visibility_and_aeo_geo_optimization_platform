import type { Pool, PoolClient } from "pg";
import { recordConnectionAcquisition, recordDatabase } from "./trace.js";

const clientProxies = new WeakMap<PoolClient, PoolClient>();

function instrumentThenable<T extends object>(target: T, started: number, statement: unknown): T {
  const then = Reflect.get(target, "then", target);
  if (typeof then !== "function") return target;
  let recorded = false;
  const record = (failed: boolean, error?: unknown) => {
    if (recorded) return;
    recorded = true;
    recordDatabase(performance.now() - started, failed, statement, error);
  };
  const observeThen = (onFulfilled?: unknown, onRejected?: unknown) =>
    Reflect.apply(then, target, [
      (result: unknown) => {
        record(false);
        return typeof onFulfilled === "function"
          ? Reflect.apply(onFulfilled, undefined, [result])
          : result;
      },
      (error: unknown) => {
        record(true, error);
        if (typeof onRejected === "function") return Reflect.apply(onRejected, undefined, [error]);
        throw error;
      },
    ]);
  const proxy = new Proxy(target, {
    get(value, property) {
      if (property === "then") return observeThen;
      if (property === "catch") return (onRejected: unknown) => observeThen(undefined, onRejected);
      if (property === "finally") {
        return (onFinally: unknown) =>
          observeThen(
            (result: unknown) => {
              if (typeof onFinally !== "function") return result;
              return Promise.resolve(Reflect.apply(onFinally, undefined, [])).then(() => result);
            },
            (error: unknown) => {
              if (typeof onFinally !== "function") throw error;
              return Promise.resolve(Reflect.apply(onFinally, undefined, [])).then(() => {
                throw error;
              });
            },
          );
      }
      const method = Reflect.get(value, property, value);
      if (typeof method !== "function") return method;
      return (...args: unknown[]) => {
        const result = Reflect.apply(method, value, args);
        return result === value ? proxy : result;
      };
    },
  });
  return proxy;
}

function measuredQuery(target: Pool | PoolClient, args: unknown[]) {
  const query = Reflect.get(target, "query", target);
  const started = performance.now();
  const statement = args[0];
  const callbackIndex = args.findIndex((argument) => typeof argument === "function");
  if (callbackIndex >= 0) {
    const callback = args[callbackIndex] as (...values: unknown[]) => unknown;
    args[callbackIndex] = function (this: unknown, ...values: unknown[]) {
      const error = values[0];
      recordDatabase(
        performance.now() - started,
        error !== null && error !== undefined,
        statement,
        error,
      );
      return Reflect.apply(callback, this, values);
    };
  }
  try {
    const result = Reflect.apply(query, target, args);
    if (callbackIndex >= 0) return result;
    if (result && typeof result === "object" && "then" in result)
      return instrumentThenable(result, started, statement);
    return result;
  } catch (error) {
    recordDatabase(performance.now() - started, true, statement, error);
    throw error;
  }
}

function instrumentClient(client: PoolClient): PoolClient {
  const existing = clientProxies.get(client);
  if (existing) return existing;
  const proxy = new Proxy(client, {
    get(target, property) {
      if (property === "query") return (...args: unknown[]) => measuredQuery(target, args);
      const value = Reflect.get(target, property, target);
      return typeof value === "function" ? value.bind(target) : value;
    },
  });
  clientProxies.set(client, proxy);
  return proxy;
}

function measuredConnect(target: Pool, args: unknown[]) {
  const connect = Reflect.get(target, "connect", target);
  const started = performance.now();
  const callbackIndex = args.findIndex((argument) => typeof argument === "function");
  if (callbackIndex >= 0) {
    const callback = args[callbackIndex] as (...values: unknown[]) => unknown;
    args[callbackIndex] = function (this: unknown, ...values: unknown[]) {
      const error = values[0];
      const client = values[1];
      recordConnectionAcquisition(performance.now() - started, error ?? undefined);
      if (client && typeof client === "object") values[1] = instrumentClient(client as PoolClient);
      return Reflect.apply(callback, this, values);
    };
  }
  try {
    const result = Reflect.apply(connect, target, args);
    if (callbackIndex >= 0) return result;
    if (result && typeof result === "object" && "then" in result) {
      return Promise.resolve(result).then(
        (client: PoolClient) => {
          recordConnectionAcquisition(performance.now() - started);
          return instrumentClient(client);
        },
        (error: unknown) => {
          recordConnectionAcquisition(performance.now() - started, error);
          throw error;
        },
      );
    }
    return result;
  } catch (error) {
    recordConnectionAcquisition(performance.now() - started, error);
    throw error;
  }
}

export function instrumentPgPool<T extends Pool>(pool: T): T {
  return new Proxy(pool, {
    get(target, property) {
      if (property === "query") return (...args: unknown[]) => measuredQuery(target, args);
      if (property === "connect") return (...args: unknown[]) => measuredConnect(target, args);
      const value = Reflect.get(target, property, target);
      return typeof value === "function" ? value.bind(target) : value;
    },
  }) as T;
}
