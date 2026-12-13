const fs = require('fs');
const path = require('path');
const crypto = require('crypto');
const express = require('express');
const {
  ChannelType,
  REST,
  Routes,
  SlashCommandBuilder,
} = require('discord.js');

const sessions = new Map();
const guildConfigs = new Map();

function parseCookies(req) {
  const header = req.headers.cookie || '';
  const out = {};
  for (const part of header.split(';')) {
    const idx = part.indexOf('=');
    if (idx > -1) {
      out[part.slice(0, idx).trim()] = decodeURIComponent(part.slice(idx + 1).trim());
    }
  }
  return out;
}

function getSession(req, secret) {
  const cookies = parseCookies(req);
  const token = cookies.dash_sid;
  if (!token) return null;
  const parts = token.split('.');
  if (parts.length !== 2) return null;
  const [sid, sig] = parts;
  const expected = crypto.createHmac('sha256', secret).update(sid).digest('hex');
  if (sig.length !== expected.length) return null;
  if (!crypto.timingSafeEqual(Buffer.from(sig), Buffer.from(expected))) return null;
  const sess = sessions.get(sid);
  if (!sess || Date.now() > sess.expiresAt) {
    sessions.delete(sid);
    return null;
  }
  return sess;
}

function setSessionCookie(res, sid, secret) {
  const sig = crypto.createHmac('sha256', secret).update(sid).digest('hex');
  const val = sid + '.' + sig;
  res.setHeader(
    'Set-Cookie',
    `dash_sid=${encodeURIComponent(val)}; Path=/; HttpOnly; SameSite=Lax; Max-Age=604800`
  );
}

function resolveIndexHtml() {
  const candidates = [
    path.join(__dirname, 'index.html'),
    path.join(__dirname, 'public', 'index.html'),
  ];
  for (const p of candidates) {
    if (fs.existsSync(p)) return p;
  }
  return null;
}

function getGuildConfig(guildId, state) {
  if (state && state.guildConfigs && state.guildConfigs[guildId]) {
    return state.guildConfigs[guildId];
  }
  if (!guildConfigs.has(guildId)) {
    guildConfigs.set(guildId, {
      commands: [],
      welcomeEnabled: false,
      welcomeChannelId: '',
      welcomeMessage: 'أهلاً {user} نورت السيرفر!',
      suggestionsEnabled: true,
      suggestionsChannelId: '',
    });
  }
  return guildConfigs.get(guildId);
}

function saveGuildConfig(guildId, cfg, state) {
  const clean = {
    commands: Array.isArray(cfg.commands) ? cfg.commands : [],
    welcomeEnabled: Boolean(cfg.welcomeEnabled),
    welcomeChannelId: String(cfg.welcomeChannelId || '').trim(),
    welcomeMessage:
      typeof cfg.welcomeMessage === 'string' && cfg.welcomeMessage.trim()
        ? cfg.welcomeMessage
        : 'أهلاً {user} نورت السيرفر!',
    suggestionsEnabled:
      cfg.suggestionsEnabled === undefined ? true : Boolean(cfg.suggestionsEnabled),
    suggestionsChannelId: String(cfg.suggestionsChannelId || '').trim(),
  };
  guildConfigs.set(guildId, clean);
  if (state && typeof state === 'object') {
    state.guildConfigs =
      state.guildConfigs && typeof state.guildConfigs === 'object' ? state.guildConfigs : {};
    state.guildConfigs[guildId] = clean;
  }
  return clean;
}

async function deployGuildSlashCommands(client, guildId, commands) {
  const token = process.env.DISCORD_TOKEN || process.env.TOKEN || client.token;
  const appId = process.env.CLIENT_ID || client.application?.id || client.user?.id;
  if (!token || !appId) {
    throw new Error('تعذر نشر الأوامر: تأكد من توفر التوكن و CLIENT_ID.');
  }

  const built = [];

  for (const cmd of commands || []) {
    if (!cmd || !cmd.name) continue;
    const cleanName = String(cmd.name)
      .toLowerCase()
      .replace(/[^a-z0-9_-]/g, '')
      .slice(0, 32);
    if (!cleanName) continue;

    built.push(
      new SlashCommandBuilder()
        .setName(cleanName)
        .setDescription(String(cmd.description || 'أمر مخصص').slice(0, 100))
        .toJSON()
    );
  }

  const rest = new REST({ version: '10' }).setToken(token);
  await rest.put(Routes.applicationGuildCommands(appId, guildId), { body: built });
}

function registerDashboard(client, state = {}) {
  const app = express();
  const PORT = process.env.PORT || 3000;
  const SESSION_SECRET = process.env.SESSION_SECRET || 'default_dev_session_secret';

  app.use(express.json());

  app.get('/', (req, res) => {
    const htmlPath = resolveIndexHtml();
    if (!htmlPath) {
      return res.status(404).type('text/plain').send('لم يتم العثور على ملف index.html');
    }
    res.sendFile(htmlPath);
  });

  app.get('/auth/discord', (req, res) => {
    const clientId = process.env.CLIENT_ID || client.application?.id || client.user?.id;
    const redirectUri = (process.env.REDIRECT_URI || '').trim();
    if (!clientId || !redirectUri) {
      return res
        .status(500)
        .type('text/plain')
        .send('يرجى ضبط CLIENT_ID و REDIRECT_URI في متغيرات البيئة.');
    }

    const oauthState = crypto.randomBytes(16).toString('hex');
    sessions.set('oauth_' + oauthState, {
      expiresAt: Date.now() + 10 * 60 * 1000,
    });

    const params = new URLSearchParams({
      client_id: clientId,
      redirect_uri: redirectUri,
      response_type: 'code',
      scope: 'identify guilds',
      state: oauthState,
    });

    res.redirect('https://discord.com/api/oauth2/authorize?' + params.toString());
  });

  app.get('/auth/discord/callback', async (req, res) => {
    try {
      const { code, state: oauthState } = req.query;
      if (!code || !oauthState) {
        return res.status(400).send('طلب تسجيل الدخول غير مكتمل.');
      }
      const pending = sessions.get('oauth_' + oauthState);
      sessions.delete('oauth_' + oauthState);
      if (!pending || Date.now() > pending.expiresAt) {
        return res.status(400).send('انتهت صلاحية جلسة التحقق، أعد المحاولة.');
      }

      const clientId = process.env.CLIENT_ID || client.application?.id || client.user?.id;
      const clientSecret = process.env.CLIENT_SECRET;
      const redirectUri = (process.env.REDIRECT_URI || '').trim();
      if (!clientId || !clientSecret || !redirectUri) {
        return res.status(500).send('إعدادات OAuth2 غير مكتملة في متغيرات البيئة.');
      }

      const tokenRes = await fetch('https://discord.com/api/oauth2/token', {
        method: 'POST',
        headers: { 'Content-Type': 'application/x-www-form-urlencoded' },
        body: new URLSearchParams({
          client_id: clientId,
          client_secret: clientSecret,
          grant_type: 'authorization_code',
          code: String(code),
          redirect_uri: redirectUri,
        }),
      });

      if (!tokenRes.ok) {
        return res.status(401).send('فشل التحقق من رمز الدخول مع Discord.');
      }
      const tokenData = await tokenRes.json();

      const userRes = await fetch('https://discord.com/api/users/@me', {
        headers: { Authorization: 'Bearer ' + tokenData.access_token },
      });
      if (!userRes.ok) {
        return res.status(401).send('تعذر جلب بيانات حساب المستخدم.');
      }
      const userData = await userRes.json();

      let guildsData = [];
      const guildsRes = await fetch('https://discord.com/api/users/@me/guilds', {
        headers: { Authorization: 'Bearer ' + tokenData.access_token },
      });
      if (guildsRes.ok) {
        guildsData = await guildsRes.json();
      }

      const sid = crypto.randomBytes(24).toString('hex');
      sessions.set(sid, {
        user: {
          id: userData.id,
          username: userData.username,
          globalName: userData.global_name || userData.username,
        },
        guilds: guildsData.map((g) => ({
          id: g.id,
          name: g.name,
          owner: Boolean(g.owner),
          permissions: String(g.permissions || '0'),
        })),
        expiresAt: Date.now() + 7 * 24 * 60 * 60 * 1000,
      });

      setSessionCookie(res, sid, SESSION_SECRET);
      res.redirect('/');
    } catch (err) {
      res.status(500).send('حدث خطأ أثناء تسجيل الدخول: ' + (err.message || ''));
    }
  });

  app.post('/auth/logout', (req, res) => {
    const cookies = parseCookies(req);
    const token = cookies.dash_sid;
    if (token) {
      const sid = token.split('.')[0];
      sessions.delete(sid);
    }
    res.setHeader('Set-Cookie', 'dash_sid=; Path=/; HttpOnly; Max-Age=0');
    res.json({ ok: true });
  });

  app.get('/api/me', (req, res) => {
    const sess = getSession(req, SESSION_SECRET);
    res.json({
      botReady: Boolean(client.isReady ? client.isReady() : client.user),
      user: sess ? sess.user : null,
    });
  });

  app.get('/api/guilds', (req, res) => {
    const sess = getSession(req, SESSION_SECRET);
    if (!sess) {
      return res.status(401).json({ error: 'يجب تسجيل الدخول أولاً.' });
    }
    const MANAGE_GUILD = 0x20n;
    const ADMINISTRATOR = 0x8n;

    const shared = (sess.guilds || [])
      .filter((g) => {
        const perms = BigInt(g.permissions || '0');
        const canManage =
          g.owner ||
          (perms & ADMINISTRATOR) === ADMINISTRATOR ||
          (perms & MANAGE_GUILD) === MANAGE_GUILD;
        return canManage && client.guilds.cache.has(g.id);
      })
      .map((g) => ({
        id: g.id,
        name: g.name,
      }));

    res.json({ guilds: shared });
  });

  app.get('/api/config/:guildId', (req, res) => {
    const sess = getSession(req, SESSION_SECRET);
    if (!sess) {
      return res.status(401).json({ error: 'يجب تسجيل الدخول أولاً.' });
    }
    const { guildId } = req.params;
    if (!client.guilds.cache.has(guildId)) {
      return res.status(404).json({ error: 'البوت غير موجود في هذا السيرفر.' });
    }
    res.json(getGuildConfig(guildId, state));
  });

  app.put('/api/config/:guildId', async (req, res) => {
    const sess = getSession(req, SESSION_SECRET);
    if (!sess) {
      return res.status(401).json({ error: 'يجب تسجيل الدخول أولاً.' });
    }
    const { guildId } = req.params;
    if (!client.guilds.cache.has(guildId)) {
      return res.status(404).json({ error: 'البوت غير موجود في هذا السيرفر.' });
    }

    try {
      const saved = saveGuildConfig(guildId, req.body || {}, state);
      await deployGuildSlashCommands(client, guildId, saved.commands);
      res.json({ ok: true, config: saved });
    } catch (err) {
      res.status(500).json({ error: err.message || 'تعذر حفظ ونشر الإعدادات.' });
    }
  });

  app.listen(PORT, '0.0.0.0', () => console.log('Dashboard listening on ' + PORT));
}

module.exports = { registerDashboard, getGuildConfig };
