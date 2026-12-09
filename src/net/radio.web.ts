import { useSyncExternalStore } from 'react';
import type { RadioState } from './radioTypes';

export type { RadioState } from './radioTypes';

/** The web preview has no native audio module: the radio is shown but stays off. */
const state: RadioState = {
  status: 'off',
  micOn: false,
  allowed: true,
  speaking: [],
  muted: [],
  error: null,
};

export const radio = {
  get: () => state,
  subscribe: (_l: () => void) => () => {},
  join: async () => {},
  setMic: (_on: boolean) => {},
  setMuted: (_identity: string, _muted: boolean) => {},
  leave: () => {},
};

export const useRadio = () => useSyncExternalStore(radio.subscribe, radio.get);
