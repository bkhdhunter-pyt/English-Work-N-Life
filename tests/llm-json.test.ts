import { describe, expect, it } from "vitest";
import { extractJson } from "@/lib/llm/json";

describe("extractJson", () => {
  it("parses plain JSON", () => {
    expect(extractJson('{"reply":"hi"}', ["reply"])).toEqual({ reply: "hi" });
  });
  it("drops a <think> block before the answer", () => {
    expect(extractJson('<think>let me {plan} this</think>\n{"reply":"ok"}', ["reply"])).toEqual({ reply: "ok" });
  });
  it("reads JSON wrapped in a ```json fence", () => {
    expect(extractJson('```json\n{"reply":"ok","n":1}\n```', ["reply"])).toEqual({ reply: "ok", n: 1 });
  });
  it("skips leading prose", () => {
    expect(extractJson('Here is the JSON: {"reply":"ok"} hope it helps', ["reply"])).toEqual({ reply: "ok" });
  });
  it("handles braces and escaped quotes inside strings", () => {
    expect(extractJson('{"reply":"use {curly} and \\"quotes\\"","x":{"y":[1,{"z":2}]}}', ["reply", "x"])).toEqual({
      reply: 'use {curly} and "quotes"',
      x: { y: [1, { z: 2 }] },
    });
  });
  it("throws BAD_JSON when a required key is missing", () => {
    expect(() => extractJson('{"other":1}', ["reply"])).toThrow("BAD_JSON");
  });
  it("throws BAD_JSON when there is no JSON object", () => {
    expect(() => extractJson("Sorry, I cannot help with that.", ["reply"])).toThrow("BAD_JSON");
    expect(() => extractJson('{"reply": "unterminated', ["reply"])).toThrow("BAD_JSON");
  });
});
