import { test, expect } from "vitest";
import { patch, preview, rebase } from "../src/web/draft";
import { concepts } from "../fixtures/concepts";
import type { Design } from "../src/shared/design";

const base = {
  variants: { a: concepts("/lake").set["/variants/a"] },
} as unknown as Design;
const path = "/variants/a/screens/home/nodes/cta/style";
test("draft preserves untouched styles across a concurrent edit", () => {
  const draft = {
    ...base.variants.a.screens.home.nodes.cta.style,
    color: "red",
  };
  const edits = { [path]: draft };
  expect(patch(base, edits)).toEqual({
    set: { [path + "/color"]: "red" },
    remove: [],
  });
  const next = structuredClone(base);
  next.variants.a.screens.home.nodes.cta.style!.padding = "5px";
  const rebased = preview(next, rebase(base, next, edits));
  expect(rebased.variants.a.screens.home.nodes.cta.style).toMatchObject({
    color: "red",
    padding: "5px",
  });
  expect(next.variants.a.screens.home.nodes.cta.style!.color).not.toBe("red");
});
test("rebase rejects removed layers and conflicting list membership", () => {
  const next = structuredClone(base);
  delete next.variants.a.screens.home.nodes.cta;
  next.variants.a.screens.home.nodes.intro.children = ["title", "subtitle"];
  expect(() => rebase(base, next, { [path]: { color: "red" } })).toThrow(
    "removed",
  );
  expect(() =>
    rebase(base, next, {
      "/variants/a/screens/home/nodes/intro/children": [
        "cta",
        "title",
        "subtitle",
      ],
    }),
  ).toThrow("section list changed");
});
