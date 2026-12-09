export type RadioState = {
  status: 'off' | 'connecting' | 'on';
  /** Microphone is live (the player turned it on and the server allows it). */
  micOn: boolean;
  /** False while the server has silenced this player (the shadow, or a caught runner). */
  allowed: boolean;
  /** Player ids talking right now. */
  speaking: string[];
  /** Player ids this player chose not to hear. */
  muted: string[];
  error: string | null;
};
