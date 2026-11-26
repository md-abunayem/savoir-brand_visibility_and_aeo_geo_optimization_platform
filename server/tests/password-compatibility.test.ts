import { expect, it } from "vitest";
import native from "bcrypt";
import portable from "bcryptjs";

it("preserves existing bcrypt passwords and produces compatible hashes", async () => {
  const password = "Workers-compatible-test-password!";
  const existing = await native.hash(password, 12);
  expect(await portable.compare(password, existing)).toBe(true);
  expect(await portable.compare("wrong-password", existing)).toBe(false);
  expect(await native.compare(password, await portable.hash(password, 12))).toBe(true);
});
