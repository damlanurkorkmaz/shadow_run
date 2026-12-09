import { AudioSession, registerGlobals } from '@livekit/react-native';
import { type Participant, type RemoteParticipant, Room, RoomEvent } from 'livekit-client';
import { useSyncExternalStore } from 'react';
import type { RadioState } from './radioTypes';
import { session } from './session';

export type { RadioState } from './radioTypes';

/**
 * Team radio. The game server hands out a short-lived token and decides who may talk and
 * listen; this module only connects, follows those permissions and keeps the UI informed.
 * The microphone always starts off and is only turned on by the player.
 */
registerGlobals();

let state: RadioState = {
  status: 'off',
  micOn: false,
  allowed: true,
  speaking: [],
  muted: [],
  error: null,
};
let room: Room | null = null;
/** The player's own choice; the mic is only live when this is on and the server allows it. */
let micWanted = false;
const listeners = new Set<() => void>();

const set = (patch: Partial<RadioState>) => {
  state = { ...state, ...patch };
  listeners.forEach((l) => l());
};

const syncSubscriptions = (r: Room) => {
  for (const p of r.remoteParticipants.values()) applyMute(p);
};

const applyMute = (p: RemoteParticipant) => {
  const off = state.muted.includes(p.identity) || !state.allowed;
  for (const pub of p.audioTrackPublications.values()) {
    if (pub.isSubscribed === off) pub.setSubscribed(!off);
  }
};

const syncMic = async () => {
  if (!room) return;
  const live = micWanted && state.allowed;
  try {
    await room.localParticipant.setMicrophoneEnabled(live);
    set({ micOn: live });
  } catch {
    // no permission from the phone, or the server just took it away
    micWanted = false;
    set({
      micOn: false,
      error: live ? 'Mikrofona izin verilmedi. Ayarlar’dan açabilirsin.' : null,
    });
  }
};

const waitForToken = () =>
  new Promise<{ url: string; token: string }>((resolve, reject) => {
    const timer = setTimeout(() => {
      off();
      reject(new Error('timeout'));
    }, 8000);
    const off = session.onVoice((v) => {
      clearTimeout(timer);
      off();
      if ('error' in v) reject(new Error(v.error));
      else resolve(v);
    });
    session.send({ t: 'voice' });
  });

export const radio = {
  get: () => state,
  subscribe(l: () => void) {
    listeners.add(l);
    return () => {
      listeners.delete(l);
    };
  },

  /** Joins the current room's radio, listening only; the mic stays off. */
  async join() {
    if (room || state.status === 'connecting') return;
    set({ status: 'connecting', error: null });
    try {
      const { url, token } = await waitForToken();
      await AudioSession.startAudioSession();
      const r = new Room({ adaptiveStream: false, dynacast: false });
      r.on(RoomEvent.ActiveSpeakersChanged, (speakers: Participant[]) => set({ speaking: speakers.map((p) => p.identity) }))
        .on(RoomEvent.TrackSubscribed, (_t, _pub, p) => applyMute(p))
        .on(RoomEvent.TrackPublished, (_pub, p) => applyMute(p))
        .on(RoomEvent.ParticipantPermissionsChanged, (_prev, p) => {
          if (p !== r.localParticipant) return;
          // the server shut the radio off for this round (shadow, caught) or turned it back on
          set({ allowed: p.permissions?.canSubscribe !== false });
          syncSubscriptions(r);
          void syncMic();
        })
        .on(RoomEvent.Disconnected, () => {
          if (room === r) radio.leave();
        });
      room = r;
      await r.connect(url, token, { autoSubscribe: true });
      set({
        status: 'on',
        allowed: r.localParticipant.permissions?.canSubscribe !== false,
      });
      syncSubscriptions(r);
    } catch {
      room = null;
      void AudioSession.stopAudioSession();
      set({
        status: 'off',
        error: 'Telsize bağlanılamadı. Biraz sonra tekrar dene.',
      });
    }
  },

  /** Turns the player's microphone on or off (only works while the radio is allowed). */
  setMic(on: boolean) {
    micWanted = on;
    void syncMic();
  },

  /** Stops hearing one player, or hears them again. */
  setMuted(identity: string, muted: boolean) {
    const list = state.muted.filter((x) => x !== identity);
    set({ muted: muted ? [...list, identity] : list });
    const p = room?.remoteParticipants.get(identity);
    if (p) applyMute(p);
  },

  leave() {
    const r = room;
    room = null;
    micWanted = false;
    set({ status: 'off', micOn: false, speaking: [], allowed: true });
    if (r) void r.disconnect();
    void AudioSession.stopAudioSession();
  },
};

// leaving the game room (any screen, any reason) also leaves its radio
session.subscribe(() => {
  if (!session.get().room && (room || state.status !== 'off')) radio.leave();
});

export const useRadio = () => useSyncExternalStore(radio.subscribe, radio.get);
