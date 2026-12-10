import { timingSafeEqual } from 'node:crypto';
import { createServer, type IncomingMessage, type ServerResponse } from 'node:http';
import { WebSocketServer } from 'ws';
import { isOffensive } from '../../src/net/nameFilter';
import { cleanName, GOLGE_IDS, isRoomCode, KACAK_IDS, type Profile } from '../../src/net/protocol';
import { openDb } from './db';
import { type Conn, createRooms } from './rooms';
import { isSignalPath, proxySignalHttp, proxySignalUpgrade } from './signalProxy';
import { createVoice, voiceFromEnv } from './voice';

const PORT = Number(process.env.PORT ?? 2567);
const DB_FILE = process.env.DB_FILE ?? './data/shadowrun.db';
const APP_SCHEME = 'shadowrun';

export const startServer = (port = PORT, dbFile = DB_FILE) => {
  const db = openDb(dbFile);
  const voiceCfg = voiceFromEnv();
  const signalTarget = voiceCfg ? new URL(voiceCfg.apiUrl) : null;
  const rooms = createRooms(db, voiceCfg ? createVoice(voiceCfg) : null);

  const json = (res: ServerResponse, status: number, body: unknown) => {
    res.writeHead(status, { 'content-type': 'application/json; charset=utf-8', 'cache-control': 'no-store' });
    res.end(JSON.stringify(body));
  };

  const readBody = (req: IncomingMessage) =>
    new Promise<Record<string, unknown>>((resolve) => {
      let data = '';
      req.setEncoding('utf8');
      req.on('data', (chunk: string) => {
        data += chunk;
        if (data.length > 4096) req.destroy();
      });
      req.on('end', () => {
        try {
          const v = JSON.parse(data || '{}');
          resolve(v && typeof v === 'object' ? v : {});
        } catch {
          resolve({});
        }
      });
      req.on('error', () => resolve({}));
    });

  const authed = (req: IncomingMessage): Profile | null => {
    const h = req.headers.authorization ?? '';
    return h.startsWith('Bearer ') ? db.byToken(h.slice(7)) : null;
  };

  /** Moderation: reports are read and acted on with ADMIN_TOKEN (set on the server only). */
  const adminToken = process.env.ADMIN_TOKEN ?? '';
  const isAdmin = (req: IncomingMessage) => {
    if (adminToken.length < 24) return false;
    const h = Buffer.from(req.headers.authorization ?? '');
    const want = Buffer.from(`Bearer ${adminToken}`);
    return h.length === want.length && timingSafeEqual(h, want);
  };

  const charOr = (v: unknown, ids: readonly string[], fallback: string) =>
    typeof v === 'string' && ids.includes(v) ? v : fallback;

  // light per-IP limit on account creation
  const created = new Map<string, number[]>();
  const allowCreate = (ip: string) => {
    const now = Date.now();
    const list = (created.get(ip) ?? []).filter((t) => now - t < 3_600_000);
    if (list.length >= 20) return false;
    list.push(now);
    created.set(ip, list);
    return true;
  };

  const escape = (s: string) => s.replace(/[&<>"']/g, (c) => `&#${c.charCodeAt(0)};`);

  /** Turkish for Turkish browsers, English for everyone else; `?lang=` overrides. */
  const langOf = (req: IncomingMessage, url: URL): 'tr' | 'en' => {
    const q = url.searchParams.get('lang');
    if (q === 'tr' || q === 'en') return q;
    return /^\s*tr\b/i.test(String(req.headers['accept-language'] ?? '')) ? 'tr' : 'en';
  };

  const invitePage = (code: string, lang: 'tr' | 'en') => {
    const k = escape(code);
    const txt =
      lang === 'tr'
        ? {
            brand: 'Gölge Ebe',
            call: 'Arkadaşın seni bir odaya çağırıyor.',
            open: 'Uygulamada aç',
            help: 'Uygulama açılmazsa Gölge Ebe’de “Arkadaşlarla oyna”ya gir ve bu kodu yaz.',
          }
        : {
            brand: 'Hide &amp; Glow',
            call: 'Your friend is inviting you to a room.',
            open: 'Open in the app',
            help: 'If the app doesn’t open, go to “Play with friends” in Hide &amp; Glow and type this code.',
          };
    return `<!doctype html><html lang="${lang}"><head><meta charset="utf-8">
<meta name="viewport" content="width=device-width,initial-scale=1"><title>${txt.brand} · ${k}</title>
<style>body{margin:0;min-height:100vh;display:grid;place-items:center;background:#0b0f1a;color:#eef2fb;font:17px/1.5 system-ui,sans-serif;text-align:center;padding:24px}
.c{max-width:360px}h1{font-size:30px;margin:0 0 8px}.k{font-size:44px;letter-spacing:8px;color:#ffcf6b;font-weight:800;margin:16px 0}
a{display:block;background:#ffcf6b;color:#2b1d00;text-decoration:none;font-weight:800;border-radius:16px;padding:16px;margin-top:16px}p{color:#9aa6c2}</style></head>
<body><div class="c"><h1>${txt.brand}</h1><p>${txt.call}</p><div class="k">${k}</div>
<a href="${APP_SCHEME}://oda/${k}">${txt.open}</a>
<p>${txt.help}</p></div></body></html>`;
  };

  const pageHead = (lang: string, title: string) => `<!doctype html><html lang="${lang}"><head><meta charset="utf-8">
<meta name="viewport" content="width=device-width,initial-scale=1"><title>${title}</title>
<style>body{margin:0;background:#0b0f1a;color:#eef2fb;font:16px/1.6 system-ui,sans-serif;padding:24px}main{max-width:680px;margin:auto}h1{font-size:28px}h2{font-size:18px;margin-top:28px;color:#ffcf6b}p,li{color:#c9d3ea}a{color:#ffcf6b}</style></head>`;

  const privacyTr = `${pageHead('tr', 'Gölge Ebe · Gizlilik')}
<body><main><h1>Gölge Ebe gizlilik politikası</h1>
<p>Gölge Ebe’yi (İngilizce adıyla Hide &amp; Glow) hesap açmadan tek başına oynayabilirsin; bu durumda hiçbir bilgin sunucumuza gönderilmez.</p>
<h2>Online oynarken saklananlar</h2><ul>
<li>Seçtiğin takma ad</li>
<li>Seçtiğin karakterler</li>
<li>Oyun istatistiklerin: topladığın ışıklar, oynadığın turlar, galibiyetler</li>
<li>Telefonunu tanımak için rastgele bir giriş anahtarının özeti (anahtarın kendisi yalnızca telefonunda durur)</li>
<li>Eklediğin arkadaşlar ve engellediğin oyuncular</li>
<li>Gönderdiğin şikayetler (kimi, hangi sebeple ve hangi odada şikayet ettiğin)</li>
</ul>
<p>Ad, e-posta, telefon numarası, konum, kişiler ya da reklam kimliği toplanmaz. Bilgilerin kimseyle paylaşılmaz ve satılmaz. Sunucu, bağlantı sırasında güvenlik için IP adresini geçici olarak kullanır; kalıcı olarak saklamaz.</p>
<h2>Odalarda görünenler</h2><p>Aynı odadaki oyuncular takma adını ve karakterini görür.</p>
<h2>Takım telsizi (sesli konuşma)</h2><p>Telsiz isteğe bağlıdır ve mikrofonun kapalı başlar. Açarsan sesin yalnızca aynı odadaki oyunculara canlı olarak iletilir; kaydedilmez, saklanmaz ve dinlenmez. Ses, kendi sunucumuzda çalışan bir ses sunucusu üzerinden geçer. Tur sırasında yalnızca yakalanmamış Kaçaklar birbirini duyar. İstediğin oyuncuyu sessize alabilirsin.</p>
<h2>Güvenlik: şikayet ve engelleme</h2><p>Takma adlar küfür ve hakarete karşı filtrelenir. Lobide ya da arkadaş listesinde bir oyuncunun “…” düğmesinden onu şikayet edebilir ya da engelleyebilirsin. Engellediğin oyuncu seni davet edemez, odana giremez; sesini ve hızlı mesajlarını duymazsın. Şikayetler 24 saat içinde incelenir; kuralları çiğneyen hesaplar silinir.</p>
<h2>Hesabını silmek</h2><p>Uygulamada Profil → Hesabımı sil adımıyla hesabın ve sunucudaki bütün bilgilerin hemen ve kalıcı olarak silinir.</p>
<h2>Çocuklar</h2><p>Oyun 13 yaş altındaki çocuklardan bilerek kişisel bilgi toplamaz; takma ad dışında kişisel bilgi istenmez.</p>
<p><a href="/privacy">English</a></p>
</main></body></html>`;

  const privacyEn = `${pageHead('en', 'Hide &amp; Glow · Privacy')}
<body><main><h1>Hide &amp; Glow privacy policy</h1>
<p>You can play Hide &amp; Glow (called Gölge Ebe in Turkish) on your own without an account; then none of your information is sent to our server.</p>
<h2>What we keep when you play online</h2><ul>
<li>The nickname you choose</li>
<li>The characters you choose</li>
<li>Your game stats: lights collected, rounds played, wins</li>
<li>A digest of a random sign-in key that recognises your phone (the key itself stays only on your phone)</li>
<li>The friends you add and the players you block</li>
<li>Reports you send (who you reported, why, and in which room)</li>
</ul>
<p>We don’t collect your name, email, phone number, location, contacts or advertising ID. Your information is never shared or sold. During a connection the server uses your IP address briefly for security; it doesn’t store it.</p>
<h2>What others in a room see</h2><p>Players in the same room see your nickname and character.</p>
<h2>Team radio (voice chat)</h2><p>The radio is optional and your microphone starts off. If you turn it on, your voice goes live only to players in the same room; it isn’t recorded, stored or listened to. Audio passes through a voice server that runs on our own server. During a round only Runners who haven’t been caught hear each other. You can mute any player.</p>
<h2>Safety: reporting and blocking</h2><p>Nicknames are filtered for swearing and slurs. In the lobby or in your friends list, tap a player’s “…” button to report or block them. A blocked player can’t invite you or join your room, and you won’t hear their voice or quick messages. Reports are reviewed within 24 hours; accounts that break the rules are deleted.</p>
<h2>Deleting your account</h2><p>In the app, Profile → Delete my account removes your account and all your information from the server, immediately and permanently.</p>
<h2>Children</h2><p>The game doesn’t knowingly collect personal information from children under 13; nothing personal is asked for apart from a nickname.</p>
<p><a href="/gizlilik">Türkçe</a></p>
</main></body></html>`;

  const SUPPORT_EMAIL = 'damlanrkorkmaz@gmail.com';
  const mail = `<a href="mailto:${SUPPORT_EMAIL}">${SUPPORT_EMAIL}</a>`;

  const supportTr = `${pageHead('tr', 'Gölge Ebe · Destek')}
<body><main><h1>Gölge Ebe destek</h1>
<p>Bir sorun mu yaşadın, bir önerin mi var? Bize e-postayla yaz: ${mail}. Genellikle birkaç gün içinde cevap veririz.</p>
<p>Yazarken telefonunun modelini, iOS sürümünü ve sorunun ne zaman olduğunu eklersen daha hızlı yardımcı olabiliriz.</p>
<h2>Sık sorulanlar</h2>
<p><b>Arkadaşımın odasına nasıl girerim?</b><br>Ana sayfada “Arkadaşlarla oyna”ya dokun, bir takma ad seç ve arkadaşının paylaştığı 4 karakterlik kodu yaz. Davet linkine dokunarak da girebilirsin.</p>
<p><b>Telsizde sesim gitmiyor.</b><br>Telsize “Katıl” ile girip mikrofon düğmesini aç. İzin daha önce reddedildiyse iPhone’da Ayarlar → Gölge Ebe → Mikrofon’u aç. Tur sırasında yalnızca yakalanmamış Kaçaklar konuşabilir.</p>
<p><b>Oyunun dilini nasıl değiştiririm?</b><br>Ana sayfada ses düğmesinin yanındaki dünya düğmesine dokun ve Türkçe ya da English’i seç.</p>
<p><b>Rahatsız eden bir oyuncuyu nasıl şikayet ederim?</b><br>Lobide ya da Arkadaşlar ekranında oyuncunun yanındaki “…” düğmesine dokun, “Şikayet et” ya da “Engelle”yi seç. Acil bir durumda bize e-postayla da yazabilirsin: ${mail}.</p>
<p><b>Hesabımı nasıl silerim?</b><br>Profil → Hesabımı sil. Hesabın ve sunucudaki bütün bilgilerin hemen ve kalıcı olarak silinir.</p>
<p><a href="/gizlilik">Gizlilik politikası</a> · <a href="/support">English</a></p>
</main></body></html>`;

  const supportEn = `${pageHead('en', 'Hide &amp; Glow · Support')}
<body><main><h1>Hide &amp; Glow support</h1>
<p>Having a problem or got an idea? Email us at ${mail}. We usually reply within a few days.</p>
<p>It helps if you include your phone model, iOS version and when the problem happened.</p>
<h2>Frequently asked questions</h2>
<p><b>How do I join my friend’s room?</b><br>On the home screen tap “Play with friends”, choose a nickname and type the 4-character code your friend shared. You can also tap their invite link.</p>
<p><b>Nobody can hear me on the radio.</b><br>Join the radio with “Join” and turn on the mic button. If you denied permission earlier, go to Settings → Hide &amp; Glow → Microphone on your iPhone. During a round only Runners who haven’t been caught can talk.</p>
<p><b>How do I change the game’s language?</b><br>On the home screen tap the globe button next to the sound button and choose English or Türkçe.</p>
<p><b>How do I report a player who bothers me?</b><br>In the lobby or on the Friends screen, tap the “…” button next to the player and choose Report or Block. In urgent cases you can also email us at ${mail}.</p>
<p><b>How do I delete my account?</b><br>Profile → Delete my account. Your account and all your information on the server are deleted immediately and permanently.</p>
<p><a href="/privacy">Privacy policy</a> · <a href="/destek">Türkçe</a></p>
</main></body></html>`;

  const server = createServer(async (req, res) => {
    if (signalTarget && isSignalPath(req.url)) return proxySignalHttp(signalTarget, req, res);
    try {
      const url = new URL(req.url ?? '/', 'http://x');
      const path = url.pathname.replace(/\/+$/, '') || '/';

      if (req.method === 'GET' && path === '/v1/saglik') return json(res, 200, { ok: true, rooms: rooms.roomCount(), voice: !!voiceCfg });

      if (req.method === 'GET' && (path === '/destek' || path === '/support')) {
        res.writeHead(200, { 'content-type': 'text/html; charset=utf-8' });
        return res.end(path === '/destek' ? supportTr : supportEn);
      }

      if (req.method === 'GET' && (path === '/gizlilik' || path === '/privacy')) {
        res.writeHead(200, { 'content-type': 'text/html; charset=utf-8' });
        return res.end(path === '/gizlilik' ? privacyTr : privacyEn);
      }

      const invite = path.match(/^\/oda\/([A-Za-z0-9]{4})$/);
      if (req.method === 'GET' && invite) {
        const code = invite[1].toUpperCase();
        if (!isRoomCode(code)) return json(res, 404, { error: 'not-found' });
        res.writeHead(200, { 'content-type': 'text/html; charset=utf-8' });
        return res.end(invitePage(code, langOf(req, url)));
      }

      if (req.method === 'POST' && path === '/v1/hesap') {
        const ip = String(req.headers['x-forwarded-for'] ?? req.socket.remoteAddress ?? '').split(',')[0].trim();
        if (!allowCreate(ip)) return json(res, 429, { code: 'rate', error: 'Çok fazla deneme. Biraz sonra tekrar dene.' });
        const body = await readBody(req);
        const name = cleanName(body.name);
        if (!name) return json(res, 400, { code: 'name', error: 'Takma ad 2-16 karakter olmalı; harf, rakam, boşluk, _ . - kullanılabilir.' });
        if (isOffensive(name)) return json(res, 400, { code: 'name-bad', error: 'Bu takma ad kullanılamaz.' });
        const out = db.create(
          name,
          charOr(body.kacakChar, KACAK_IDS, 'fener'),
          charOr(body.golgeChar, GOLGE_IDS, 'murekkep'),
        );
        return json(res, 201, out);
      }

      if (path === '/v1/ben') {
        const me = authed(req);
        if (!me) return json(res, 401, { code: 'auth', error: 'Hesap bulunamadı.' });
        if (req.method === 'GET') return json(res, 200, { profile: me });
        if (req.method === 'PATCH') {
          const body = await readBody(req);
          const name = body.name === undefined ? me.name : cleanName(body.name);
          if (!name) return json(res, 400, { code: 'name', error: 'Takma ad 2-16 karakter olmalı.' });
          if (body.name !== undefined && isOffensive(name)) return json(res, 400, { code: 'name-bad', error: 'Bu takma ad kullanılamaz.' });
          const profile = db.update(
            me.id,
            name,
            charOr(body.kacakChar, KACAK_IDS, me.kacakChar),
            charOr(body.golgeChar, GOLGE_IDS, me.golgeChar),
          );
          return json(res, 200, { profile });
        }
        if (req.method === 'DELETE') {
          rooms.kick(me.id);
          db.remove(me.id);
          return json(res, 200, { deleted: true });
        }
      }

      if (path.startsWith('/v1/yonetim/')) {
        if (!isAdmin(req)) return json(res, 404, { code: 'not-found', error: 'Yok.' });
        if (req.method === 'GET' && path === '/v1/yonetim/sikayetler') return json(res, 200, { reports: db.openReports() });
        const done = path.match(/^\/v1\/yonetim\/sikayet\/(\d+)$/);
        if (req.method === 'POST' && done) {
          db.markHandled(Number(done[1]));
          return json(res, 200, { ok: true });
        }
        // removing an abusive account: it leaves every room and is deleted with its friends and blocks
        const ban = path.match(/^\/v1\/yonetim\/oyuncu\/([\w-]{1,64})$/);
        if (req.method === 'DELETE' && ban) {
          rooms.kick(ban[1]);
          db.remove(ban[1]);
          return json(res, 200, { deleted: true });
        }
        return json(res, 404, { code: 'not-found', error: 'Yok.' });
      }

      if (req.method === 'POST' && path === '/v1/ben/isik') {
        const me = authed(req);
        if (!me) return json(res, 401, { code: 'auth', error: 'Hesap bulunamadı.' });
        const body = await readBody(req);
        const profile = db.addOffline(me.id, Number(body.points) || 0);
        return json(res, 200, { profile });
      }

      return json(res, 404, { error: 'not-found' });
    } catch (err) {
      console.error(err);
      return json(res, 500, { code: 'server', error: 'Sunucu hatası.' });
    }
  });

  const wss = new WebSocketServer({ noServer: true, maxPayload: 4096 });
  server.on('upgrade', (req, socket, head) => {
    if (signalTarget && isSignalPath(req.url)) {
      proxySignalUpgrade(signalTarget, req, socket, head);
      return;
    }
    if (!req.url?.startsWith('/v1/ws')) {
      socket.destroy();
      return;
    }
    wss.handleUpgrade(req, socket, head, (ws) => wss.emit('connection', ws, req));
  });

  wss.on('connection', (ws) => {
    const c: Conn = { ws, profile: null, roomCode: null, msgCount: 0, windowStart: Date.now() };
    let alive = true;
    ws.on('pong', () => {
      alive = true;
    });
    const hb = setInterval(() => {
      if (!alive) {
        ws.terminate();
        return;
      }
      alive = false;
      ws.ping();
    }, 15_000);
    ws.on('message', (data) => rooms.handle(c, data.toString()));
    ws.on('close', () => {
      clearInterval(hb);
      rooms.drop(c);
    });
    ws.on('error', () => ws.terminate());
  });

  server.listen(port);
  console.log(`Gölge Ebe / Hide & Glow sunucusu ${port} portunda`);

  return {
    server,
    close: () =>
      new Promise<void>((resolve) => {
        rooms.close();
        for (const ws of wss.clients) ws.terminate();
        wss.close();
        server.close(() => {
          db.close();
          resolve();
        });
      }),
  };
};

if (process.env.SHADOWRUN_NO_AUTOSTART !== '1') {
  const app = startServer();
  const stop = () => app.close().then(() => process.exit(0));
  process.on('SIGTERM', stop);
  process.on('SIGINT', stop);
}
