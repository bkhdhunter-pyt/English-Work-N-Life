// @vitest-environment jsdom
import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
import { __resetTts, speakVia, stopAll, TTS_FALLBACK_EVENT } from "@/lib/tts";

class FakeAudio {
  static all: FakeAudio[] = [];
  src = "";
  paused = true;
  onended: (() => void) | null = null;
  onerror: (() => void) | null = null;
  constructor() {
    FakeAudio.all.push(this);
  }
  play() {
    this.paused = false;
    return Promise.resolve();
  }
  pause() {
    this.paused = true;
  }
  finish() {
    this.paused = true;
    this.onended?.();
  }
}

let fetchMock: ReturnType<typeof vi.fn>;
const cancel = vi.fn();
const flush = () => new Promise((r) => setTimeout(r, 0));
const wav = () => new Response(new Blob(["RIFF"], { type: "audio/wav" }), { status: 200 });
const opts = (browser = vi.fn(async () => {})) => ({ voice: "af_heart", speed: 1, browser });

beforeEach(() => {
  __resetTts();
  FakeAudio.all = [];
  fetchMock = vi.fn(async (_url: string, init?: RequestInit) => {
    if (init?.signal?.aborted) throw new DOMException("aborted", "AbortError");
    return wav();
  });
  vi.stubGlobal("fetch", fetchMock);
  vi.stubGlobal("Audio", FakeAudio);
  vi.stubGlobal("speechSynthesis", { cancel, speak: vi.fn() });
  URL.createObjectURL = vi.fn(() => `blob:${Math.random()}`);
  URL.revokeObjectURL = vi.fn();
  cancel.mockClear();
});
afterEach(() => vi.unstubAllGlobals());

describe("speakVia", () => {
  it("plays Kokoro audio and does not use the browser voice", async () => {
    const o = opts();
    const done = speakVia("auto", "Hello there", o);
    await flush();
    expect(fetchMock).toHaveBeenCalledWith("/api/tts", expect.objectContaining({ method: "POST" }));
    const audio = FakeAudio.all[0];
    expect(audio.paused).toBe(false);
    audio.finish();
    await done;
    expect(o.browser).not.toHaveBeenCalled();
  });

  it("falls back to the browser voice when Kokoro is down, announcing it once", async () => {
    fetchMock.mockImplementation(async () => new Response(JSON.stringify({ code: "TTS_DOWN" }), { status: 503 }));
    const events: Event[] = [];
    window.addEventListener(TTS_FALLBACK_EVENT, (e) => events.push(e));
    const o = opts();
    await speakVia("kokoro", "One", o);
    await speakVia("kokoro", "Two", o);
    expect(o.browser).toHaveBeenCalledTimes(2);
    expect(events).toHaveLength(1);
  });

  it("in auto mode stops retrying Kokoro for a while after a failure", async () => {
    fetchMock.mockImplementation(async () => new Response("{}", { status: 503 }));
    const o = opts();
    await speakVia("auto", "One", o);
    await speakVia("auto", "Two", o);
    expect(fetchMock).toHaveBeenCalledTimes(1);
    expect(o.browser).toHaveBeenCalledTimes(2);
  });

  it("a new speak cuts off the previous one", async () => {
    void speakVia("auto", "First sentence", opts());
    await flush();
    const first = FakeAudio.all[0];
    expect(first.paused).toBe(false);
    void speakVia("auto", "Second sentence", opts());
    expect(first.paused).toBe(true);
    expect(cancel).toHaveBeenCalled();
  });

  it("aborts a request that is still loading when a new speak starts", async () => {
    let firstSignal: AbortSignal | undefined;
    fetchMock.mockImplementationOnce((_u: string, init?: RequestInit) => {
      firstSignal = init?.signal ?? undefined;
      return new Promise(() => {});
    });
    void speakVia("auto", "Slow", opts());
    await flush();
    void speakVia("auto", "Fast", opts());
    expect(firstSignal?.aborted).toBe(true);
  });

  it("reuses cached audio for the same sentence", async () => {
    const p1 = speakVia("auto", "Same sentence", opts());
    await flush();
    FakeAudio.all.at(-1)!.finish();
    await p1;
    const p2 = speakVia("auto", "Same  sentence", opts());
    await flush();
    FakeAudio.all.at(-1)!.finish();
    await p2;
    expect(fetchMock).toHaveBeenCalledTimes(1);
  });

  it("browser engine never calls the server", async () => {
    const o = opts();
    await speakVia("browser", "Hi", o);
    expect(fetchMock).not.toHaveBeenCalled();
    expect(o.browser).toHaveBeenCalledTimes(1);
  });

  it("stopAll pauses Kokoro audio and cancels the browser voice", async () => {
    void speakVia("auto", "Long answer", opts());
    await flush();
    stopAll();
    expect(FakeAudio.all[0].paused).toBe(true);
    expect(cancel).toHaveBeenCalled();
  });

  it("reads Kokoro sentence by sentence, loading the next one while the first plays", async () => {
    const done = speakVia("auto", "Liverpool is a great choice. Did Salah score twice last night?", opts());
    await flush();
    expect(fetchMock).toHaveBeenCalledTimes(2);
    const bodies = fetchMock.mock.calls.map((c) => JSON.parse((c[1] as RequestInit).body as string).text);
    expect(bodies).toEqual(["Liverpool is a great choice.", "Did Salah score twice last night?"]);
    const audio = FakeAudio.all[0];
    const firstSrc = audio.src;
    audio.finish();
    await flush();
    expect(audio.src).not.toBe(firstSrc);
    expect(audio.paused).toBe(false);
    audio.finish();
    await done;
  });

  it("stopAll drops the sentences still waiting", async () => {
    const done = speakVia("auto", "Liverpool is a great choice. Did Salah score twice last night?", opts());
    await flush();
    const audio = FakeAudio.all[0];
    const firstSrc = audio.src;
    stopAll();
    audio.finish();
    await done;
    expect(audio.src).toBe(firstSrc);
  });

  it("if Kokoro fails after the first sentence, the browser voice reads the rest", async () => {
    let n = 0;
    fetchMock.mockImplementation(async () => (n++ === 0 ? wav() : new Response("{}", { status: 503 })));
    const o = opts();
    const done = speakVia("auto", "Liverpool is a great choice. Did Salah score twice last night?", o);
    await flush();
    FakeAudio.all[0].finish();
    await done;
    expect(o.browser).toHaveBeenCalledWith("Did Salah score twice last night?");
  });

  it("calls onStart once, just before the first sentence plays", async () => {
    const onStart = vi.fn();
    const done = speakVia("kokoro", "One. Two.", { ...opts(), onStart });
    await flush();
    expect(onStart).toHaveBeenCalledTimes(1);
    expect(FakeAudio.all[0].paused).toBe(false);
    FakeAudio.all[0].finish();
    await flush();
    FakeAudio.all[0].finish();
    await done;
    expect(onStart).toHaveBeenCalledTimes(1);
  });

  it("leaves onStart to the browser voice when Kokoro fails before speaking", async () => {
    fetchMock.mockImplementation(async () => new Response("down", { status: 503 }));
    const onStart = vi.fn();
    const o = opts();
    await speakVia("auto", "Hello there", { ...o, onStart });
    expect(o.browser).toHaveBeenCalled();
    expect(onStart).not.toHaveBeenCalled();
  });
});
