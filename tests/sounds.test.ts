import { afterEach, describe, expect, it, vi } from "vitest";
import { LEVEL_UP_SOUND, playLevelUpSound } from "@/lib/sounds";

afterEach(() => vi.unstubAllGlobals());

describe("playLevelUpSound", () => {
  it("plays the victory sound from public/sounds", async () => {
    const play = vi.fn(() => Promise.resolve());
    const made: { src: string; volume: number }[] = [];
    vi.stubGlobal(
      "Audio",
      class {
        volume = 1;
        play = play;
        constructor(public src: string) {
          made.push(this);
        }
      },
    );
    await playLevelUpSound();
    expect(LEVEL_UP_SOUND).toBe("/sounds/level-up.mp3");
    expect(made[0].src).toBe(LEVEL_UP_SOUND);
    expect(made[0].volume).toBeLessThan(1);
    expect(play).toHaveBeenCalledOnce();
  });

  it("stays quiet when the browser blocks audio", async () => {
    vi.stubGlobal(
      "Audio",
      class {
        volume = 1;
        play = () => Promise.reject(new Error("NotAllowedError"));
      },
    );
    await expect(playLevelUpSound()).resolves.toBeUndefined();
  });
});
