import { describe, expect, it } from "vitest";
import { processingState, SLOW_AFTER_MS, STUCK_AFTER_MS } from "./processing";

describe("processingState", () => {
  it("is normal while the report is being built", () => {
    expect(processingState(0)).toBe("normal");
    expect(processingState(SLOW_AFTER_MS - 1)).toBe("normal");
  });
  it("warns after a minute", () => {
    expect(processingState(SLOW_AFTER_MS)).toBe("slow");
    expect(processingState(STUCK_AFTER_MS - 1)).toBe("slow");
  });
  it("asks the user to contact the team after a few minutes", () => {
    expect(processingState(STUCK_AFTER_MS)).toBe("stuck");
  });
});
