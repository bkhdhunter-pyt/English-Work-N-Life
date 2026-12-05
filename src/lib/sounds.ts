/** Short celebration sound played on a level-up (file in public/sounds). */
export const LEVEL_UP_SOUND = "/sounds/level-up.mp3";

/** Play the level-up sound; silent if the browser blocks audio or the file is missing. */
export async function playLevelUpSound(): Promise<void> {
  try {
    const a = new Audio(LEVEL_UP_SOUND);
    a.volume = 0.7;
    await a.play();
  } catch {
    // Audio blocked or unavailable: the visual celebration still shows.
  }
}
