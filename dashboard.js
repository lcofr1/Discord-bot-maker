const fs = require('fs');
const path = require('path');
const crypto = require('crypto');
const express = require('express');
const {
  ChannelType,
  EmbedBuilder,
  ActionRowBuilder,
  ButtonBuilder,
  ButtonStyle,
} = require('discord.js');

const sessions = new Map();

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

function pushLog(state, text) {
  if (!state || typeof state !== 'object') return;
  if (!Array.isArray(state.modLogs)) state.modLogs = [];
  const t = new Date().toLocaleTimeString('en-GB', { hour: '2-digit', minute: '2-digit' });
  state.modLogs.unshift('[' + t + '] ' + text);
  if (state.modLogs.length > 30) state.modLogs.pop();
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

function registerDashboard(client, state = {}) {
  const app = express();
  const PORT = process.env.PORT || 3000;
  const SESSION_SECRET = process.env.SESSION_SECRET || 'default_dev_session_secret';

  state.cfg = state.cfg && typeof state.cfg === 'object' ? state.cfg : {};
  state.ratings = Array.isArray(state.ratings) ? state.ratings : [];
  state.modLogs = Array.isArray(state.modLogs) ? state.modLogs : [];

  app.use(express.json());

  app.get('/', (req, res) => {
    const htmlPath = resolveIndexHtml();
    if (!htmlPath) {
      return res.status(404).type('text/plain').send('لم يتم العثور على ملف index.html');
    }
    res.sendFile(htmlPath);
  });

  app.get('/auth/discord', (req, res) => {
    const clientId = process.env.CLIENT_ID || client.user?.id;
    const redirectUri = process.env.REDIRECT_URI;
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

      const clientId = process.env.CLIENT_ID || client.user?.id;
      const clientSecret = process.env.CLIENT_SECRET;
      const redirectUri = process.env.REDIRECT_URI;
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
          avatar: userData.avatar
            ? `https://cdn.discordapp.com/avatars/${userData.id}/${userData.avatar}.png`
            : null,
        },
        guilds: guildsData.map((g) => ({
          id: g.id,
          name: g.name,
          icon: g.icon ? `https://cdn.discordapp.com/icons/${g.id}/${g.icon}.png` : null,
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
    if (!sess) {
      return res.json({ authenticated: false, user: null, guilds: [] });
    }
    res.json({
      authenticated: true,
      user: sess.user,
      guilds: sess.guilds,
    });
  });

  app.get('/api/state', (req, res) => {
    const guild = client.guilds.cache.first();
    const textChannels = guild
      ? guild.channels.cache
          .filter((c) => c.type === ChannelType.GuildText)
          .map((c) => ({ id: c.id, name: c.name }))
      : [];
    const voiceChannels = guild
      ? guild.channels.cache
          .filter((c) => c.type === ChannelType.GuildVoice)
          .map((c) => ({ id: c.id, name: c.name }))
      : [];
    const roles = guild
      ? guild.roles.cache
          .filter((r) => !r.managed && r.id !== guild.id)
          .map((r) => ({ id: r.id, name: r.name }))
      : [];

    const avgRating =
      state.ratings.length > 0
        ? (state.ratings.reduce((acc, item) => acc + Number(item.stars || 0), 0) / state.ratings.length).toFixed(1)
        : '0.0';

    res.json({
      online: Boolean(client.user),
      tag: client.user ? client.user.tag : 'جاري التشغيل...',
      ping: client.ws.ping || 0,
      guildsCount: client.guilds.cache.size,
      membersCount: guild ? guild.memberCount || 0 : 0,
      avgRating,
      textChannels,
      voiceChannels,
      roles,
      cfg: state.cfg,
      ratings: state.ratings,
      modLogs: state.modLogs,
    });
  });

  app.post('/api/tickets/settings', (req, res) => {
    const b = req.body || {};
    if (typeof b.channelId === 'string') state.cfg.channelId = b.channelId;
    if (typeof b.roleId === 'string') state.cfg.roleId = b.roleId;
    if (typeof b.title === 'string' && b.title.trim()) state.cfg.title = b.title.trim();
    if (typeof b.desc === 'string' && b.desc.trim()) state.cfg.desc = b.desc.trim();
    if (typeof b.welcome === 'string' && b.welcome.trim()) state.cfg.welcome = b.welcome.trim();
    if (typeof b.welcomeChannelId === 'string') state.cfg.welcomeChannelId = b.welcomeChannelId;
    if (typeof b.welcomeMsg === 'string' && b.welcomeMsg.trim()) state.cfg.welcomeMsg = b.welcomeMsg.trim();

    pushLog(state, 'تم تحديث إعدادات التذاكر والترحيب من لوحة التحكم.');
    res.json({ ok: true });
  });

  app.post('/api/tickets/deploy', async (req, res) => {
    try {
      const guild = client.guilds.cache.first();
      if (!guild) return res.status(400).json({ ok: false, error: 'السيرفر غير متاح.' });

      const targetId = (req.body && req.body.channelId) || state.cfg.channelId;
      const ch = targetId ? await guild.channels.fetch(targetId).catch(() => null) : null;
      if (!ch || !ch.isTextBased()) {
        return res.status(400).json({ ok: false, error: 'اختر روماً كتابياً صحيحاً لإرسال لوحة التذاكر.' });
      }

      const emb = new EmbedBuilder()
        .setTitle(state.cfg.title || 'التذاكر')
        .setDescription(state.cfg.desc || 'اضغط على الزر لفتح تذكرة جديدة.')
        .setColor(0x5865f2);

      const row = new ActionRowBuilder().addComponents(
        new ButtonBuilder().setCustomId('open_ticket').setLabel('فتح تذكرة').setStyle(ButtonStyle.Primary)
      );

      await ch.send({ embeds: [emb], components: [row] });
      pushLog(state, 'تم إرسال لوحة التذاكر في #' + ch.name + '.');
      res.json({ ok: true, msg: 'تم إرسال لوحة التذاكر في #' + ch.name + '.' });
    } catch (err) {
      res.status(500).json({ ok: false, error: err.message || 'تعذر إرسال لوحة التذاكر.' });
    }
  });

  app.post('/api/ratings/add', async (req, res) => {
    try {
      const { stars, comment, channelId, by } = req.body || {};
      const num = Number(stars);
      if (!num || num < 1 || num > 5) {
        return res.status(400).json({ ok: false, error: 'التقييم يجب أن يكون من 1 إلى 5.' });
      }

      const cleanComment = String(comment || 'بدون تعليق').trim();
      const cleanBy = String(by || 'لوحة التحكم').trim();
      const entry = {
        stars: num,
        comment: cleanComment,
        by: cleanBy,
        time: new Date().toLocaleTimeString('en-GB', { hour: '2-digit', minute: '2-digit' }),
      };

      state.ratings.unshift(entry);
      if (state.ratings.length > 40) state.ratings.pop();

      if (channelId) {
        const ch = await client.channels.fetch(channelId).catch(() => null);
        if (ch && ch.isTextBased()) {
          await ch.send({
            content: '⭐'.repeat(num) + ' **(' + num + '/5)** — ' + cleanComment + ' *(بواسطة ' + cleanBy + ')*',
          });
        }
      }

      pushLog(state, 'تم تسجيل تقييم (' + num + '/5) من ' + cleanBy + '.');
      res.json({ ok: true, ratings: state.ratings });
    } catch (err) {
      res.status(500).json({ ok: false, error: 'تعذر إضافة التقييم.' });
    }
  });

  app.post('/api/mod/send', async (req, res) => {
    try {
      const { channelId, message } = req.body || {};
      if (!channelId || !String(message || '').trim()) {
        return res.status(400).json({ ok: false, error: 'يجب اختيار الروم وكتابة نص الرسالة.' });
      }
      const ch = await client.channels.fetch(channelId).catch(() => null);
      if (!ch || !ch.isTextBased()) {
        return res.status(400).json({ ok: false, error: 'الروم المحدد غير صالح.' });
      }
      await ch.send(String(message).trim());
      pushLog(state, 'تم إرسال رسالة إلى #' + ch.name + '.');
      res.json({ ok: true, msg: 'تم إرسال الرسالة إلى #' + ch.name + '.' });
    } catch (err) {
      res.status(500).json({ ok: false, error: 'تعذر إرسال الرسالة.' });
    }
  });

  app.post('/api/mod/action', async (req, res) => {
    try {
      const guild = client.guilds.cache.first();
      if (!guild) return res.status(400).json({ ok: false, error: 'السيرفر غير موجود.' });

      const { action, userId, channelId, voiceChannelId, minutes, amount, reason } = req.body || {};
      const cleanReason = String(reason || 'بدون سبب').trim();

      if (action === 'clear') {
        const ch = await client.channels.fetch(channelId).catch(() => null);
        const amt = Number(amount);
        if (!ch || !ch.bulkDelete || !amt || amt < 1 || amt > 100) {
          return res.status(400).json({ ok: false, error: 'اختر روماً وعدد رسائل صحيح (1 - 100).' });
        }
        const del = await ch.bulkDelete(amt, true);
        const msg = 'تم حذف ' + del.size + ' رسالة في #' + ch.name + '.';
        pushLog(state, msg);
        return res.json({ ok: true, msg });
      }

      if (action === 'lock' || action === 'unlock') {
        const ch = await client.channels.fetch(channelId).catch(() => null);
        if (!ch || ch.type !== ChannelType.GuildText || !ch.permissionOverwrites) {
          return res.status(400).json({ ok: false, error: 'اختر روماً كتابياً صحيحاً.' });
        }
        const isLock = action === 'lock';
        await ch.permissionOverwrites.edit(guild.roles.everyone, {
          SendMessages: isLock ? false : null,
        });
        const msg = isLock ? 'تم قفل #' + ch.name + '.' : 'تم إلغاء قفل #' + ch.name + '.';
        pushLog(state, msg);
        return res.json({ ok: true, msg });
      }

      if (!userId) return res.status(400).json({ ok: false, error: 'يرجى إدخال آيدي العضو (User ID).' });
      const member = await guild.members.fetch(String(userId).trim()).catch(() => null);
      if (!member) return res.status(404).json({ ok: false, error: 'العضو غير موجود في السيرفر.' });

      if (action === 'move') {
        const vCh = voiceChannelId ? await guild.channels.fetch(voiceChannelId).catch(() => null) : null;
        if (!vCh || vCh.type !== ChannelType.GuildVoice) {
          return res.status(400).json({ ok: false, error: 'اختر الروم الصوتي المراد السحب إليه.' });
        }
        if (!member.voice?.channel) {
          return res.status(400).json({ ok: false, error: 'العضو غير متواجد في أي روم صوتي حالياً.' });
        }
        await member.voice.setChannel(vCh);
        const msg = 'تم سحب ' + member.user.tag + ' إلى ' + vCh.name + '.';
        pushLog(state, msg);
        return res.json({ ok: true, msg });
      }

      if (action === 'timeout') {
        const mins = Number(minutes);
        if (!member.moderatable || !mins || mins < 1 || mins > 40320) {
          return res.status(400).json({ ok: false, error: 'تعذر إعطاء التايم أوت أو المدة غير صحيحة (1 - 40320).' });
        }
        await member.timeout(mins * 60 * 1000, cleanReason);
        const msg = 'تم إعطاء ' + member.user.tag + ' تايم أوت لمدة ' + mins + ' دقيقة (' + cleanReason + ').';
        pushLog(state, msg);
        return res.json({ ok: true, msg });
      }

      if (action === 'untimeout') {
        if (!member.moderatable) {
          return res.status(400).json({ ok: false, error: 'تعذر إلغاء التايم أوت عن هذا العضو.' });
        }
        await member.timeout(null, cleanReason || 'إلغاء التايم أوت');
        const msg = 'تم إلغاء التايم أوت عن ' + member.user.tag + '.';
        pushLog(state, msg);
        return res.json({ ok: true, msg });
      }

      if (action === 'kick') {
        if (!member.kickable) return res.status(400).json({ ok: false, error: 'تعذر طرد هذا العضو.' });
        await member.kick(cleanReason);
        const msg = 'تم طرد ' + member.user.tag + ' (' + cleanReason + ').';
        pushLog(state, msg);
        return res.json({ ok: true, msg });
      }

      if (action === 'ban') {
        if (!member.bannable) return res.status(400).json({ ok: false, error: 'تعذر حظر هذا العضو.' });
        await member.ban({ reason: cleanReason });
        const msg = 'تم حظر ' + member.user.tag + ' (' + cleanReason + ').';
        pushLog(state, msg);
        return res.json({ ok: true, msg });
      }

      return res.status(400).json({ ok: false, error: 'إجراء غير معروف.' });
    } catch (err) {
      res.status(500).json({ ok: false, error: err.message || 'فشل تنفيذ الإجراء.' });
    }
  });

  app.listen(PORT, '0.0.0.0', () => console.log('Dashboard listening on ' + PORT));
}

module.exports = { registerDashboard };
  
