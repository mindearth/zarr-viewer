import { describe, expect, it } from "vitest";
import {
  applyChassisPatch,
  parseViewerState,
} from "../state/useViewerState";

describe("?fade URL param", () => {
  const fadeOf = (qs: string) => parseViewerState(new URLSearchParams(qs)).fade;

  it("is null when absent", () => {
    expect(fadeOf("")).toBeNull();
  });

  it("parses fractions in (0, 1]", () => {
    expect(fadeOf("fade=0.15")).toBe(0.15);
    expect(fadeOf("fade=1")).toBe(1);
    expect(fadeOf("fade=0.001")).toBe(0.001);
  });

  it("ignores invalid values", () => {
    for (const v of ["0", "-0.2", "1.5", "abc", "", "NaN", "Infinity"]) {
      expect(fadeOf(`fade=${v}`)).toBeNull();
    }
  });

  it("serializes a value and removes the param when null", () => {
    const p = new URLSearchParams("rescale=0,200");
    applyChassisPatch(p, { fade: 0.15 });
    expect(p.get("fade")).toBe("0.15");
    expect(parseViewerState(p).fade).toBe(0.15);
    applyChassisPatch(p, { fade: null });
    expect(p.has("fade")).toBe(false);
    expect(p.get("rescale")).toBe("0,200");
  });
});

describe("?colormap=amber URL param", () => {
  it("parses and round-trips", () => {
    expect(
      parseViewerState(new URLSearchParams("colormap=amber")).colormap,
    ).toBe("amber");
    const p = new URLSearchParams();
    applyChassisPatch(p, { colormap: "amber" });
    expect(p.toString()).toBe("colormap=amber");
    expect(parseViewerState(p).colormap).toBe("amber");
  });
});
