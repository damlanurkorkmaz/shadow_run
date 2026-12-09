import { createHmac } from 'node:crypto';

/**
 * Team radio over a self-hosted LiveKit server.
 *
 * The game server is the only one that knows the API secret. It hands each room member a
 * short-lived join token, and while a round runs it tells LiveKit who may talk and listen:
 * runners hear each other; the shadow and caught runners can neither talk nor listen.
 */
export type VoiceConfig = {
  /** LiveKit API key and secret (env only, never in the repo). */
  key: string;
  secret: string;
  /** What phones connect to, e.g. wss://shadowrun.omergocmen.com */
  publicUrl: string;
  /** How this server reaches LiveKit's API, e.g. http://livekit:7880 */
  apiUrl: string;
};

export const voiceFromEnv = (env = process.env): VoiceConfig | null => {
  const key = env.LIVEKIT_API_KEY;
  const secret = env.LIVEKIT_API_SECRET;
  const publicUrl = env.LIVEKIT_PUBLIC_URL;
  const apiUrl = env.LIVEKIT_API_URL;
  if (!key || !secret || !publicUrl || !apiUrl) return null;
  return { key, secret, publicUrl, apiUrl };
};

/** A join token is only good for connecting within this window. */
const JOIN_TTL_SECONDS = 120;
const ADMIN_TTL_SECONDS = 60;

const b64url = (data: string | Buffer) => Buffer.from(data).toString('base64url');

export const signJwt = (secret: string, claims: Record<string, unknown>) => {
  const head = b64url(JSON.stringify({ alg: 'HS256', typ: 'JWT' }));
  const body = b64url(JSON.stringify(claims));
  const sig = createHmac('sha256', secret).update(`${head}.${body}`).digest('base64url');
  return `${head}.${body}.${sig}`;
};

/** LiveKit room for a game room code. */
export const voiceRoomName = (code: string) => `sr-${code}`;

type FetchLike = (
  url: string,
  init: { method: string; headers: Record<string, string>; body: string },
) => Promise<{ ok: boolean; status: number }>;

export const createVoice = (cfg: VoiceConfig, fetchImpl: FetchLike = fetch) => {
  const now = () => Math.floor(Date.now() / 1000);

  const adminToken = (room: string) =>
    signJwt(cfg.secret, {
      iss: cfg.key,
      nbf: now() - 5,
      exp: now() + ADMIN_TTL_SECONDS,
      video: { room, roomAdmin: true },
    });

  const call = async (method: string, room: string, body: Record<string, unknown>) => {
    try {
      const res = await fetchImpl(`${cfg.apiUrl}/twirp/livekit.RoomService/${method}`, {
        method: 'POST',
        headers: {
          'content-type': 'application/json',
          authorization: `Bearer ${adminToken(room)}`,
        },
        body: JSON.stringify(body),
      });
      // 404: the person has not joined the voice room (yet); nothing to change
      return res.ok || res.status === 404;
    } catch {
      return false;
    }
  };

  return {
    url: cfg.publicUrl,

    /** Token for one person to join their room's radio, with what they may do right now. */
    token(code: string, identity: string, name: string, allowed: boolean) {
      return signJwt(cfg.secret, {
        iss: cfg.key,
        sub: identity,
        name,
        nbf: now() - 5,
        exp: now() + JOIN_TTL_SECONDS,
        video: {
          room: voiceRoomName(code),
          roomJoin: true,
          canPublish: allowed,
          canSubscribe: allowed,
          canPublishData: false,
          canPublishSources: ['microphone'],
        },
      });
    },

    /** Lets a person talk and listen, or shuts both off. */
    setAllowed(code: string, identity: string, allowed: boolean) {
      const room = voiceRoomName(code);
      return call('UpdateParticipant', room, {
        room,
        identity,
        // the API speaks protobuf JSON: track sources are enum names here, unlike the token's lower-case strings
        permission: {
          canSubscribe: allowed,
          canPublish: allowed,
          canPublishData: false,
          canPublishSources: ['MICROPHONE'],
        },
      });
    },

    /** Takes someone out of the radio (left the room, deleted their account). */
    remove(code: string, identity: string) {
      const room = voiceRoomName(code);
      return call('RemoveParticipant', room, { room, identity });
    },
  };
};

export type Voice = ReturnType<typeof createVoice>;
