import { createHash, randomBytes, randomUUID } from 'node:crypto';
import { mkdirSync } from 'node:fs';
import { dirname } from 'node:path';
import { DatabaseSync } from 'node:sqlite';
import type { Profile } from '../../src/net/protocol';

type Row = {
  id: string;
  name: string;
  kacak_char: string;
  golge_char: string;
  lights: number;
  rounds: number;
  wins: number;
  offline_at: number;
};

const toProfile = (r: Row): Profile => ({
  id: r.id,
  name: r.name,
  kacakChar: r.kacak_char,
  golgeChar: r.golge_char,
  lights: r.lights,
  rounds: r.rounds,
  wins: r.wins,
});

const hash = (token: string) => createHash('sha256').update(token).digest('hex');

export type Db = ReturnType<typeof openDb>;

/** Player accounts. Only a hash of each sign-in token is stored. */
export const openDb = (file: string) => {
  if (file !== ':memory:') mkdirSync(dirname(file), { recursive: true });
  const db = new DatabaseSync(file);
  db.exec(`
    PRAGMA journal_mode = WAL;
    PRAGMA busy_timeout = 2000;
    CREATE TABLE IF NOT EXISTS players (
      id TEXT PRIMARY KEY,
      token_hash TEXT NOT NULL UNIQUE,
      name TEXT NOT NULL,
      kacak_char TEXT NOT NULL DEFAULT 'fener',
      golge_char TEXT NOT NULL DEFAULT 'murekkep',
      lights INTEGER NOT NULL DEFAULT 0,
      rounds INTEGER NOT NULL DEFAULT 0,
      wins INTEGER NOT NULL DEFAULT 0,
      offline_at INTEGER NOT NULL DEFAULT 0,
      created_at INTEGER NOT NULL,
      last_seen INTEGER NOT NULL
    );
    CREATE TABLE IF NOT EXISTS friends (
      owner TEXT NOT NULL,
      friend TEXT NOT NULL,
      created_at INTEGER NOT NULL,
      PRIMARY KEY (owner, friend)
    );
    CREATE INDEX IF NOT EXISTS friends_by_friend ON friends (friend);
    CREATE TABLE IF NOT EXISTS blocks (
      owner TEXT NOT NULL,
      blocked TEXT NOT NULL,
      created_at INTEGER NOT NULL,
      PRIMARY KEY (owner, blocked)
    );
    CREATE TABLE IF NOT EXISTS reports (
      id INTEGER PRIMARY KEY AUTOINCREMENT,
      reporter TEXT NOT NULL,
      target TEXT NOT NULL,
      target_name TEXT NOT NULL,
      reason TEXT NOT NULL,
      room TEXT,
      created_at INTEGER NOT NULL,
      handled INTEGER NOT NULL DEFAULT 0
    );
  `);

  const qByToken = db.prepare('SELECT * FROM players WHERE token_hash = ?');
  const qById = db.prepare('SELECT * FROM players WHERE id = ?');
  const qInsert = db.prepare(
    'INSERT INTO players (id, token_hash, name, kacak_char, golge_char, created_at, last_seen) VALUES (?, ?, ?, ?, ?, ?, ?)',
  );
  const qSeen = db.prepare('UPDATE players SET last_seen = ? WHERE id = ?');
  const qUpdate = db.prepare('UPDATE players SET name = ?, kacak_char = ?, golge_char = ? WHERE id = ?');
  const qResult = db.prepare('UPDATE players SET lights = lights + ?, rounds = rounds + 1, wins = wins + ? WHERE id = ?');
  const qOffline = db.prepare('UPDATE players SET lights = lights + ?, offline_at = ? WHERE id = ?');
  const qDelete = db.prepare('DELETE FROM players WHERE id = ?');
  const qFriendsOf = db.prepare(
    'SELECT p.id, p.name, p.kacak_char FROM friends f JOIN players p ON p.id = f.friend WHERE f.owner = ? ORDER BY f.created_at DESC',
  );
  const qFriendCount = db.prepare('SELECT COUNT(*) AS n FROM friends WHERE owner = ?');
  const qIsFriend = db.prepare('SELECT 1 FROM friends WHERE owner = ? AND friend = ?');
  const qAddFriend = db.prepare('INSERT OR IGNORE INTO friends (owner, friend, created_at) VALUES (?, ?, ?)');
  const qRemoveFriend = db.prepare('DELETE FROM friends WHERE owner = ? AND friend = ?');
  const qForgetFriends = db.prepare('DELETE FROM friends WHERE owner = ? OR friend = ?');
  const qBlocksOf = db.prepare(
    'SELECT p.id, p.name, p.kacak_char FROM blocks b JOIN players p ON p.id = b.blocked WHERE b.owner = ? ORDER BY b.created_at DESC',
  );
  const qIsBlocked = db.prepare('SELECT 1 FROM blocks WHERE owner = ? AND blocked = ?');
  const qBlock = db.prepare('INSERT OR IGNORE INTO blocks (owner, blocked, created_at) VALUES (?, ?, ?)');
  const qUnblock = db.prepare('DELETE FROM blocks WHERE owner = ? AND blocked = ?');
  const qForgetBlocks = db.prepare('DELETE FROM blocks WHERE owner = ? OR blocked = ?');
  const qReport = db.prepare(
    'INSERT INTO reports (reporter, target, target_name, reason, room, created_at) VALUES (?, ?, ?, ?, ?, ?)',
  );
  const qReportsToday = db.prepare('SELECT COUNT(*) AS n FROM reports WHERE reporter = ? AND created_at > ?');
  const qOpenReports = db.prepare('SELECT * FROM reports WHERE handled = 0 ORDER BY created_at');
  const qHandled = db.prepare('UPDATE reports SET handled = 1 WHERE id = ?');

  return {
    create(name: string, kacakChar: string, golgeChar: string) {
      const id = randomUUID();
      const token = randomBytes(32).toString('base64url');
      const now = Date.now();
      qInsert.run(id, hash(token), name, kacakChar, golgeChar, now, now);
      return { token, profile: toProfile(qById.get(id) as Row) };
    },
    byToken(token: string): Profile | null {
      if (typeof token !== 'string' || token.length < 20 || token.length > 100) return null;
      const r = qByToken.get(hash(token)) as Row | undefined;
      if (!r) return null;
      qSeen.run(Date.now(), r.id);
      return toProfile(r);
    },
    byId(id: string): Profile | null {
      const r = qById.get(id) as Row | undefined;
      return r ? toProfile(r) : null;
    },
    update(id: string, name: string, kacakChar: string, golgeChar: string) {
      qUpdate.run(name, kacakChar, golgeChar, id);
      return toProfile(qById.get(id) as Row);
    },
    addResult(id: string, points: number, won: boolean) {
      qResult.run(Math.max(0, Math.round(points)), won ? 1 : 0, id);
    },
    /** Lights earned in offline rounds; capped and rate limited so it cannot be farmed by scripts. */
    addOffline(id: string, points: number) {
      const r = qById.get(id) as Row | undefined;
      if (!r) return null;
      const now = Date.now();
      if (now - r.offline_at < 60_000) return toProfile(r);
      qOffline.run(Math.max(0, Math.min(1500, Math.round(points))), now, id);
      return toProfile(qById.get(id) as Row);
    },
    remove(id: string) {
      qDelete.run(id);
      qForgetFriends.run(id, id);
      qForgetBlocks.run(id, id);
    },
    blocksOf(id: string) {
      return (qBlocksOf.all(id) as { id: string; name: string; kacak_char: string }[]).map((r) => ({
        id: r.id,
        name: r.name,
        kacakChar: r.kacak_char,
      }));
    },
    isBlocked(owner: string, blocked: string) {
      return !!qIsBlocked.get(owner, blocked);
    },
    /** Blocking also ends a friendship in both directions. */
    block(owner: string, blocked: string) {
      if (owner === blocked || !qById.get(blocked)) return false;
      qBlock.run(owner, blocked, Date.now());
      qRemoveFriend.run(owner, blocked);
      qRemoveFriend.run(blocked, owner);
      return true;
    },
    unblock(owner: string, blocked: string) {
      qUnblock.run(owner, blocked);
    },
    /** Files a report; false once a reporter has sent too many in a day. */
    report(reporter: string, target: string, reason: string, room: string | null, maxPerDay: number) {
      const me = qById.get(target) as { name: string } | undefined;
      if (!me || reporter === target) return false;
      if ((qReportsToday.get(reporter, Date.now() - 86_400_000) as { n: number }).n >= maxPerDay) return false;
      qReport.run(reporter, target, me.name, reason, room, Date.now());
      return true;
    },
    openReports() {
      return qOpenReports.all();
    },
    markHandled(id: number) {
      qHandled.run(id);
    },
    friendsOf(id: string) {
      return (qFriendsOf.all(id) as { id: string; name: string; kacak_char: string }[]).map((r) => ({
        id: r.id,
        name: r.name,
        kacakChar: r.kacak_char,
      }));
    },
    isFriend(owner: string, friend: string) {
      return !!qIsFriend.get(owner, friend);
    },
    /** Adds a friend; false if that player doesn't exist or the list is full. */
    addFriend(owner: string, friend: string, max: number) {
      if (owner === friend || !qById.get(friend)) return false;
      if ((qFriendCount.get(owner) as { n: number }).n >= max) return false;
      qAddFriend.run(owner, friend, Date.now());
      return true;
    },
    removeFriend(owner: string, friend: string) {
      qRemoveFriend.run(owner, friend);
    },
    close() {
      db.close();
    },
  };
};
