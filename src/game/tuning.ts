/** Every number that shapes how a round feels, in one place. Units: world px and seconds. */
export const TUNING = {
  duration: 180,
  /** Lights to collect when the size of the runner team is not known (a fallback). */
  goal: 15,
  /**
   * Lights to collect by the number of runners (index = runners). Tuned with bot rounds on all
   * three maps (120 rounds each) so each size wins about half the time: 1→6, 2→11, 3→15, 4→22, 5→26.
   * More runners collect faster, so the goal grows with the team.
   */
  goalByRunners: [6, 6, 11, 15, 22, 26] as readonly number[],
  /** The same for infection mode (turned Shadows free themselves by catching; bot rounds: 36–61% runner wins). */
  goalByRunnersInfection: [6, 6, 12, 17, 24, 27] as readonly number[],
  activeOrbs: 3,

  kacakSpeed: 160,
  golgeSpeed: 172,
  kucukSpeed: 100,
  dashSpeed: 390,
  dashTime: 0.35,
  dashCooldown: 4,
  revealedSlow: 0.45,
  slowFactor: 0.5,
  slowTime: 1.2,
  kucukTouchCooldown: 2,
  /** Infection mode: a runner turned Shadow is a little slower than the real one. */
  infectedSpeed: 0.92,
  /** Seconds a freshly turned Shadow needs before it can catch anyone. */
  infectedGrace: 1.5,

  kacakRadius: 18,
  golgeRadius: 20,
  orbRadius: 26,

  lanternRange: 250,
  lanternHalfAngle: 0.5,
  batteryDrain: 14,
  batteryRecharge: 5,
  batteryMinToLight: 8,

  visionKacak: 125,
  visionGolge: 200,
  /** A runner always senses the shadow this close, lit or not. */
  nearSense: 55,
  breathAfter: 4,
  blackoutTime: 5,

  stepEvery: 0.26,
  footprintLife: 2.6,
} as const;
