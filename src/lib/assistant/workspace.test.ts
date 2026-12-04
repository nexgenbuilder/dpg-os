import { describe, expect, it } from "vitest";

import {
  extractWorkspaceRecordFromToolOutput,
  formatWorkspaceParam,
  isWorkspaceCloseOutput,
  parseWorkspaceParam,
} from "./workspace";

describe("assistant workspace helpers", () => {
  it("parses and formats valid workspace URL params", () => {
    const ref = parseWorkspaceParam("estimate:abc-123");
    expect(ref).toEqual({ kind: "estimate", id: "abc-123" });
    expect(formatWorkspaceParam(ref)).toBe("estimate:abc-123");
  });

  it("rejects unknown kinds or malformed params", () => {
    expect(parseWorkspaceParam("unknown:123")).toBeNull();
    expect(parseWorkspaceParam("estimate:")).toBeNull();
    expect(parseWorkspaceParam("")).toBeNull();
  });

  it("extracts record from open_record output", () => {
    expect(
      extractWorkspaceRecordFromToolOutput("open_record", {
        opened: true,
        kind: "change_order",
        id: "co-4",
        label: "CO-4 Alvarez",
      }),
    ).toEqual({ kind: "change_order", id: "co-4", label: "CO-4 Alvarez" });
  });

  it("does not open when open_record is ambiguous", () => {
    expect(
      extractWorkspaceRecordFromToolOutput("open_record", {
        opened: false,
        ambiguous: true,
        matches: [],
      }),
    ).toBeNull();
  });

  it("extracts estimate id from start_bid and scope changes", () => {
    expect(
      extractWorkspaceRecordFromToolOutput("start_bid", {
        created: true,
        estimate_id: "est-9",
        title: "Los Altos Backyard",
      }),
    ).toEqual({ kind: "estimate", id: "est-9", label: "Los Altos Backyard" });
  });

  it("detects close_workspace output", () => {
    expect(isWorkspaceCloseOutput("close_workspace", { closed: true })).toBe(true);
    expect(isWorkspaceCloseOutput("open_record", { closed: true })).toBe(false);
  });
});