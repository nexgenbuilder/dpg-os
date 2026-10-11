import { describe, expect, it } from "vitest";
import { findMediaReferences } from "./media-references";

describe("media references", () => {
  it("finds website, blog, and frozen branding usage", () => {
    const refs = findMediaReferences(
      "/api/public/media/asset",
      [
        {
          media_id: "asset",
          placement_label: "Home image",
          selectedUrl: "/api/public/media/asset",
        },
      ],
      [
        {
          title: "Patio guide",
          featured_image_url: "/api/public/media/asset",
          social_image_url: null,
          body: "![Photo](/api/public/media/asset)",
        },
      ],
      [{ estimateLabel: "DPG-E-1 v2", logoUrl: "/api/public/media/asset" }],
    );
    expect(refs.map((item) => item.type)).toEqual(["Website", "Blog", "Blog", "Proposal branding"]);
  });

  it("returns no references for an unused asset", () => {
    expect(findMediaReferences("/unused", [], [], [])).toEqual([]);
  });
});
