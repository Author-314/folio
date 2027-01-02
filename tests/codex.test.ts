import { expect, test } from "vitest";
import { action, outcome } from "../src/server/codex.ts";
import { sourceFile } from "../src/server/contract.ts";

test("Codex shows categories and discards shell arguments", () => {
  expect(action('pwsh -Command "node --test"')).toBe("Tests");
  expect(action("Get-Content app.cs")).toBe("File inspection");
  expect(action("git status")).toBe("Git inspection");
  expect(action("echo private-message")).toBe("Command");
});
test("zero from a shell wrapper is insufficient evidence of a passing test", () => {
  expect(outcome("Tests", 0, "completed", "ℹ pass 2\nℹ fail 1")).toBe("failed");
  expect(outcome("Tests", 0, "completed", "ℹ pass 2\nℹ fail 0")).toBe("passed");
  expect(outcome("Tests", 1, "failed", "1 passed")).toBe("failed");
  expect(outcome("Tests", 0, "completed", "")).toBe("command exited 0");
});
test("source activity hides credentials and absolute paths", () => {
  for (const file of [
    "config/.env",
    "a/private.json",
    "../x.ts",
    "C:/Home/file.js",
    "auth.json",
  ])
    expect(sourceFile.safeParse(file).success).toBe(false);
  for (const file of ["src/Program.cs", "src/App.tsx", "minutes.cjs"])
    expect(sourceFile.safeParse(file).success).toBe(true);
});
