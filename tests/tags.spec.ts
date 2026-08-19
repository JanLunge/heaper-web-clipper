import { describe, expect, it } from "vitest";
import { effectiveTagIds, reconcileTagIds, toggleTag } from "@/domain/tags";

describe("tag selection", () => {
  it("keeps default exclusions separate from ad hoc tags", () => {
    const defaults = ["default-1", "default-2"];
    let state = { adHocTagIds: [] as string[], excludedDefaultTagIds: [] as string[] };

    state = toggleTag("default-1", defaults, state);
    state = toggleTag("extra", defaults, state);

    expect(state).toEqual({
      adHocTagIds: ["extra"],
      excludedDefaultTagIds: ["default-1"],
    });
    expect(effectiveTagIds(defaults, state)).toEqual(["default-2", "extra"]);
  });

  it("restores a default tag when it is toggled again", () => {
    const defaults = ["default"];
    const removed = toggleTag("default", defaults, {
      adHocTagIds: [],
      excludedDefaultTagIds: [],
    });

    expect(effectiveTagIds(defaults, toggleTag("default", defaults, removed))).toEqual(["default"]);
  });

  it("drops unavailable and duplicate tag IDs", () => {
    expect(reconcileTagIds(["a", "missing", "a", "b"], ["a", "b"])).toEqual(["a", "b"]);
  });
});

