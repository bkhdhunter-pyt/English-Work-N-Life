import { describe, expect, it } from "vitest";
import { isAllowedImageUrl, pickOpenverse, pickWikimedia } from "@/lib/images";

describe("pickOpenverse", () => {
  it("takes the first result with a thumbnail and builds the credit", () => {
    expect(
      pickOpenverse({
        results: [
          {
            thumbnail: "https://api.openverse.org/v1/images/x/thumb/",
            url: "https://live.staticflickr.com/a.jpg",
            creator: "sirdle",
            license: "by-sa",
            license_version: "2.0",
            foreign_landing_url: "https://www.flickr.com/p",
          },
        ],
      }),
    ).toEqual({
      url: "https://live.staticflickr.com/a.jpg",
      thumb: "https://api.openverse.org/v1/images/x/thumb/",
      credit: "sirdle · CC BY-SA 2.0 · Openverse",
      landing: "https://www.flickr.com/p",
    });
  });
  it("skips mature results and returns null when nothing fits", () => {
    expect(pickOpenverse({ results: [{ thumbnail: "https://api.openverse.org/t/", mature: true }] })).toBeNull();
    expect(pickOpenverse({ results: [] })).toBeNull();
    expect(pickOpenverse(null)).toBeNull();
  });
  it("handles public domain without a version", () => {
    expect(pickOpenverse({ results: [{ thumbnail: "https://api.openverse.org/t/", license: "cc0", creator: "" }] })?.credit).toBe(
      "CC0 · Openverse",
    );
  });
});

describe("pickWikimedia", () => {
  it("takes the first page with a thumbnail and strips HTML from the artist", () => {
    expect(
      pickWikimedia({
        query: {
          pages: {
            "1": {
              title: "File:A.jpg",
              imageinfo: [
                {
                  thumburl: "https://upload.wikimedia.org/a.jpg",
                  url: "https://upload.wikimedia.org/full.jpg",
                  descriptionurl: "https://commons.wikimedia.org/wiki/File:A.jpg",
                  extmetadata: { Artist: { value: "<a href='x'>Bob</a>" }, LicenseShortName: { value: "CC BY 4.0" } },
                },
              ],
            },
          },
        },
      }),
    ).toMatchObject({
      thumb: "https://upload.wikimedia.org/a.jpg",
      credit: "Bob · CC BY 4.0 · Wikimedia Commons",
      landing: "https://commons.wikimedia.org/wiki/File:A.jpg",
    });
  });
  it("returns null for empty or broken input", () => {
    expect(pickWikimedia({})).toBeNull();
    expect(pickWikimedia({ query: { pages: { "1": { imageinfo: [] } } } })).toBeNull();
    expect(pickWikimedia("x")).toBeNull();
  });
});

describe("isAllowedImageUrl", () => {
  it("allows only https image hosts on the list", () => {
    expect(isAllowedImageUrl("https://api.openverse.org/v1/images/x/thumb/")).toBe(true);
    expect(isAllowedImageUrl("https://farm5.staticflickr.com/a.jpg")).toBe(true);
    expect(isAllowedImageUrl("https://upload.wikimedia.org/a.jpg")).toBe(true);
    expect(isAllowedImageUrl("http://upload.wikimedia.org/a.jpg")).toBe(false);
    expect(isAllowedImageUrl("https://127.0.0.1:11434/")).toBe(false);
    expect(isAllowedImageUrl("https://evil.com/?u=https://upload.wikimedia.org")).toBe(false);
    expect(isAllowedImageUrl("https://upload.wikimedia.org.evil.com/a.jpg")).toBe(false);
    expect(isAllowedImageUrl("https://user@evil.com/upload.wikimedia.org")).toBe(false);
    expect(isAllowedImageUrl("file:///C:/x.png")).toBe(false);
    expect(isAllowedImageUrl("not a url")).toBe(false);
  });
});
