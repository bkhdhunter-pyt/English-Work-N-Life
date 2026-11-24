import { describe, expect, it } from "vitest";
import { parseSubtitleText } from "@/lib/transcript/subtitles";

describe("parseSubtitleText", () => {
  it("parses SRT blocks", () => {
    const srt = `1
00:00:01,000 --> 00:00:03,500
Hello there.

2
00:00:03,600 --> 00:00:05,000
How are
you?
`;
    expect(parseSubtitleText(srt)).toEqual([
      { startMs: 1000, durMs: 2500, text: "Hello there." },
      { startMs: 3600, durMs: 1400, text: "How are you?" },
    ]);
  });

  it("parses VTT and strips tags and settings", () => {
    const vtt = `WEBVTT
Kind: captions

00:01.000 --> 00:02.000 align:start position:0%
<c>Good</c> <00:00:01.500><c>morning</c>

01:00:02.000 --> 01:00:03.250
Fine.`;
    expect(parseSubtitleText(vtt)).toEqual([
      { startMs: 1000, durMs: 1000, text: "Good morning" },
      { startMs: 3602000, durMs: 1250, text: "Fine." },
    ]);
  });

  it("throws NO_TIMESTAMPS for plain text", () => {
    expect(() => parseSubtitleText("just some words")).toThrow("NO_TIMESTAMPS");
  });
});
