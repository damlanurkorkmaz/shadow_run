/** Every number that shapes how a round feels, in one place. Units: world px and seconds. */
export const TUNING = {
  duration: 180,
  goal: 15,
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
