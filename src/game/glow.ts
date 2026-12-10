/** Lantern colours a runner can unlock. Shared with the server, so no React Native here. */
export const GLOW_IDS = ['sicak', 'buz', 'zumrut', 'gul', 'mor'] as const;
export type GlowId = (typeof GLOW_IDS)[number];

const RGB: Record<GlowId, [number, number, number]> = {
  sicak: [255, 207, 107],
  buz: [127, 211, 255],
  zumrut: [110, 231, 160],
  gul: [255, 140, 175],
  mor: [190, 150, 255],
};

export const isGlowId = (x: unknown): x is GlowId => typeof x === 'string' && (GLOW_IDS as readonly string[]).includes(x);

/** The lantern's light in this colour; unknown ids get the warm default. */
export const glowRgba = (id: string | undefined, alpha: number) => {
  const [r, g, b] = RGB[isGlowId(id) ? id : 'sicak'];
  return `rgba(${r},${g},${b},${alpha})`;
};
