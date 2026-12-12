const express = require('express');
const {
  ChannelType,
  EmbedBuilder,
  ActionRowBuilder,
  ButtonBuilder,
  ButtonStyle,
} = require('discord.js');

const esc = (s) =>
  String(s || '')
    .replace(/&/g, '&amp;')
    .replace(/</g, '&lt;')
    .replace(/>/g, '&gt;')
    .replace(/"/g, '&quot;');

function pushLog(state, text) {
  if (!state || typeof state !== 'object') return;
  if (!Array.isArray(state.modLogs)) state.modLogs = [];
  const t = new Date().toLocaleTimeString('en-GB', { hour: '2-digit', minute: '2-digit' });
  state.modLogs.unshift(`[${t}] ${text}`);
  if (state.modLogs.length > 30) state.modLogs.pop();
}

function registerDashboard(client, state = {}) {
  const app = express();
  const PORT = process.env.PORT || 3000;

  state.cfg = state.cfg && typeof state.cfg === 'object' ? state.cfg : {};
  state.ratings = Array.isArray(state.ratings) ? state.ratings : [];
  state.modLogs = Array.isArray(state.modLogs) ? state.modLogs : [];

  app.use(express.json());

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
      pushLog(state, `تم إرسال لوحة التذاكر في #${ch.name}.`);
      res.json({ ok: true, msg: `تم إرسال لوحة التذاكر في #${ch.name}.` });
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

      const entry = {
        stars: num,
        comment: String(comment || 'بدون تعليق').trim(),
        by: String(by || 'لوحة التحكم').trim(),
        time: new Date().toLocaleTimeString('en-GB', { hour: '2-digit', minute: '2-digit' }),
      };

      state.ratings.unshift(entry);
      if (state.ratings.length > 40) state.ratings.pop();

      if (channelId) {
        const ch = await client.channels.fetch(channelId).catch(() => null);
        if (ch && ch.isTextBased()) {
          await ch.send({
            content: `${'⭐'.repeat(num)} **(${num}/5)** — ${entry.comment} *(بواسطة ${entry.by})*`,
          });
        }
      }

      pushLog(state, `تم تسجيل تقييم (${num}/5) من ${entry.by}.`);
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
      pushLog(state, `تم إرسال رسالة إلى #${ch.name}.`);
      res.json({ ok: true, msg: `تم إرسال الرسالة إلى #${ch.name}.` });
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
        const msg = `تم حذف ${del.size} رسالة في #${ch.name}.`;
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
        const msg = isLock ? `تم قفل #${ch.name}.` : `تم إلغاء قفل #${ch.name}.`;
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
        const msg = `تم سحب ${member.user.tag} إلى ${vCh.name}.`;
        pushLog(state, msg);
        return res.json({ ok: true, msg });
      }

      if (action === 'timeout') {
        const mins = Number(minutes);
        if (!member.moderatable || !mins || mins < 1 || mins > 40320) {
          return res.status(400).json({ ok: false, error: 'تعذر إعطاء التايم أوت أو المدة غير صحيحة (1 - 40320).' });
        }
        await member.timeout(mins * 60 * 1000, cleanReason);
        const msg = `تم إعطاء ${member.user.tag} تايم أوت لمدة ${mins} دقيقة (${cleanReason}).`;
        pushLog(state, msg);
        return res.json({ ok: true, msg });
      }

      if (action === 'untimeout') {
        if (!member.moderatable) {
          return res.status(400).json({ ok: false, error: 'تعذر إلغاء التايم أوت عن هذا العضو.' });
        }
        await member.timeout(null, cleanReason || 'إلغاء التايم أوت');
        const msg = `تم إلغاء التايم أوت عن ${member.user.tag}.`;
        pushLog(state, msg);
        return res.json({ ok: true, msg });
      }

      if (action === 'kick') {
        if (!member.kickable) return res.status(400).json({ ok: false, error: 'تعذر طرد هذا العضو.' });
        await member.kick(cleanReason);
        const msg = `تم طرد ${member.user.tag} (${cleanReason}).`;
        pushLog(state, msg);
        return res.json({ ok: true, msg });
      }

      if (action === 'ban') {
        if (!member.bannable) return res.status(400).json({ ok: false, error: 'تعذر حظر هذا العضو.' });
        await member.ban({ reason: cleanReason });
        const msg = `تم حظر ${member.user.tag} (${cleanReason}).`;
        pushLog(state, msg);
        return res.json({ ok: true, msg });
      }

      return res.status(400).json({ ok: false, error: 'إجراء غير معروف.' });
    } catch (err) {
      res.status(500).json({ ok: false, error: err.message || 'فشل تنفيذ الإجراء.' });
    }
  });

  app.get('/', (req, res) => {
    const guild = client.guilds.cache.first();
    const statusText = client.user ? `متصل (${esc(client.user.tag)})` : 'جاري التشغيل...';

    const textChList = guild
      ? guild.channels.cache
          .filter((c) => c.type === ChannelType.GuildText)
          .map((c) => ({ id: c.id, name: c.name }))
      : [];

    const voiceChList = guild
      ? guild.channels.cache
          .filter((c) => c.type === ChannelType.GuildVoice)
          .map((c) => ({ id: c.id, name: c.name }))
      : [];

    const roleList = guild
      ? guild.roles.cache
          .filter((r) => !r.managed && r.id !== guild.id)
          .map((r) => ({ id: r.id, name: r.name }))
      : [];

    const avgRating =
      state.ratings.length > 0
        ? (state.ratings.reduce((acc, item) => acc + Number(item.stars || 0), 0) / state.ratings.length).toFixed(1)
        : '0.0';

    const ticketChOpts =
      '<option value="">الروم الحالي عند استخدام الأمر</option>' +
      textChList
        .map((c) => `<option value="${esc(c.id)}" ${c.id === state.cfg.channelId ? 'selected' : ''}>#${esc(c.name)}</option>`)
        .join('');

    const welcomeChOpts =
      '<option value="">تلقائي (روم النظام أو أول روم كتابي)</option>' +
      textChList
        .map((c) => `<option value="${esc(c.id)}" ${c.id === state.cfg.welcomeChannelId ? 'selected' : ''}>#${esc(c.name)}</option>`)
        .join('');

    const sendChOpts = textChList
      .map((c) => `<option value="${esc(c.id)}">#${esc(c.name)}</option>`)
      .join('');

    const voiceOpts =
      '<option value="">اختر روم صوتي...</option>' +
      voiceChList.map((c) => `<option value="${esc(c.id)}">🔊 ${esc(c.name)}</option>`).join('');

    const rateChOpts =
      '<option value="">حفظ داخل لوحة التحكم فقط</option>' +
      textChList.map((c) => `<option value="${esc(c.id)}">#${esc(c.name)}</option>`).join('');

    const roleOpts =
      '<option value="">بدون منشن رتبة</option>' +
      roleList
        .map((r) => `<option value="${esc(r.id)}" ${r.id === state.cfg.roleId ? 'selected' : ''}>@${esc(r.name)}</option>`)
        .join('');

    const ratingsHtml =
      state.ratings.length === 0
        ? '<div class="empty">لا توجد تقييمات حتى الآن. استخدم /rate أو أضف تقييماً من هنا.</div>'
        : state.ratings
            .map(
              (r) =>
                `<div class="item">
                  <div class="item-top"><b>${'⭐'.repeat(r.stars)} (${r.stars}/5)</b><span>${esc(r.time)}</span></div>
                  <p>${esc(r.comment)}</p>
                  <small>بواسطة: ${esc(r.by)}</small>
                </div>`
            )
            .join('');

    const logsHtml =
      state.modLogs.length === 0
        ? '<div class="empty">لا توجد سجلات إدارية حتى الآن.</div>'
        : state.modLogs.map((l) => `<div class="log-row">${esc(l)}</div>`).join('');

    res.type('html').send(`<!DOCTYPE html>
<html lang="ar" dir="rtl">
<head>
  <meta charset="UTF-8" />
  <meta name="viewport" content="width=device-width,initial-scale=1.0" />
  <title>لوحة التحكم المتطورة</title>
  <style>
    :root {
      --bg: #070b14;
      --card: #0f172a;
      --border: #1e293b;
      --text: #f8fafc;
      --muted: #94a3b8;
      --accent: #3b82f6;
      --accent-hover: #2563eb;
      --danger: #dc2626;
      --warn: #d97706;
    }
    * { box-sizing: border-box; }
    body {
      margin: 0;
      font-family: system-ui, -apple-system, "Segoe UI", Tahoma, sans-serif;
      background: radial-gradient(circle at top right, #111c36 0%, var(--bg) 55%);
      color: var(--text);
      min-height: 100vh;
    }
    .topbar {
      position: sticky;
      top: 0;
      z-index: 30;
      display: flex;
      align-items: center;
      justify-content: space-between;
      gap: 12px;
      padding: 12px 16px;
      background: rgba(15, 23, 42, 0.92);
      backdrop-filter: blur(10px);
      border-bottom: 1px solid var(--border);
    }
    .top-right { display: flex; align-items: center; gap: 12px; }
    .dots-btn {
      width: 42px;
      height: 42px;
      border-radius: 12px;
      border: 1px solid #334155;
      background: #1e293b;
      color: #fff;
      font-size: 22px;
      cursor: pointer;
      display: flex;
      align-items: center;
      justify-content: center;
    }
    .dots-btn:hover { background: var(--accent); border-color: var(--accent); }
    .title { margin: 0; font-size: 16px; font-weight: 800; }
    .sub { font-size: 12px; color: var(--muted); }
    .top-actions { display: flex; align-items: center; gap: 8px; }
    .pill {
      background: rgba(59, 130, 246, 0.14);
      color: #93c5fd;
      border: 1px solid rgba(59, 130, 246, 0.35);
      padding: 6px 11px;
      border-radius: 999px;
      font-size: 12px;
      font-weight: 700;
      white-space: nowrap;
    }
    .refresh-btn {
      background: #1e293b;
      color: #e2e8f0;
      border: 1px solid #334155;
      padding: 7px 11px;
      border-radius: 10px;
      font-size: 12px;
      font-weight: 700;
      cursor: pointer;
    }
    .backdrop {
      display: none;
      position: fixed;
      inset: 0;
      background: rgba(0, 0, 0, 0.6);
      z-index: 40;
    }
    .backdrop.open { display: block; }
    .sidebar {
      position: fixed;
      top: 0;
      right: -290px;
      width: 280px;
      height: 100%;
      background: var(--card);
      border-left: 1px solid var(--border);
      z-index: 50;
      padding: 18px 14px;
      transition: right 0.22s ease;
      display: flex;
      flex-direction: column;
      gap: 8px;
    }
    .sidebar.open { right: 0; }
    .side-head {
      display: flex;
      align-items: center;
      justify-content: space-between;
      padding-bottom: 12px;
      border-bottom: 1px solid var(--border);
      margin-bottom: 6px;
    }
    .close-btn {
      background: #1e293b;
      color: #cbd5e1;
      border: 0;
      border-radius: 8px;
      padding: 6px 10px;
      cursor: pointer;
      font-weight: 700;
    }
    .nav-btn {
      width: 100%;
      padding: 12px 14px;
      border-radius: 11px;
      border: 1px solid transparent;
      background: transparent;
      color: #cbd5e1;
      font-size: 14px;
      font-weight: 700;
      cursor: pointer;
      display: flex;
      align-items: center;
      justify-content: space-between;
    }
    .nav-btn:hover { background: #1e293b; color: #fff; }
    .nav-btn.active { background: var(--accent); color: #fff; border-color: #60a5fa; }
    .container { max-width: 880px; margin: 0 auto; padding: 16px; }
    .stats {
      display: grid;
      grid-template-columns: repeat(4, 1fr);
      gap: 10px;
      margin-bottom: 16px;
    }
    @media (max-width: 640px) { .stats { grid-template-columns: repeat(2, 1fr); } }
    .stat {
      background: var(--card);
      border: 1px solid var(--border);
      border-radius: 14px;
      padding: 12px;
      text-align: center;
    }
    .stat span { font-size: 12px; color: var(--muted); display: block; }
    .stat b { font-size: 18px; color: #60a5fa; margin-top: 4px; display: block; }
    .panel { display: none; }
    .panel.active { display: block; }
    .card {
      background: var(--card);
      border: 1px solid var(--border);
      border-radius: 16px;
      padding: 16px;
      margin-bottom: 14px;
    }
    .card h3 { margin: 0 0 10px; font-size: 16px; font-weight: 800; }
    .hint { font-size: 12px; color: var(--muted); margin-top: 4px; }
    label { display: block; margin-top: 11px; font-size: 13px; color: #cbd5e1; font-weight: 600; }
    input, select, textarea {
      width: 100%;
      padding: 10px 12px;
      margin-top: 6px;
      border-radius: 10px;
      border: 1px solid #334155;
      background: var(--bg);
      color: #fff;
      font-size: 14px;
      font-family: inherit;
    }
    .grid-2 { display: grid; grid-template-columns: 1fr; gap: 10px; }
    .grid-3 { display: grid; grid-template-columns: 1fr; gap: 10px; }
    @media (min-width: 640px) {
      .grid-2 { grid-template-columns: repeat(2, 1fr); }
      .grid-3 { grid-template-columns: repeat(3, 1fr); }
    }
    .btn {
      margin-top: 12px;
      width: 100%;
      padding: 11px 14px;
      border: 0;
      border-radius: 10px;
      background: var(--accent);
      color: #fff;
      font-weight: 800;
      font-size: 14px;
      cursor: pointer;
    }
    .btn:hover { background: var(--accent-hover); }
    .btn-secondary { background: #1e293b; border: 1px solid #334155; }
    .btn-warn { background: var(--warn); }
    .btn-danger { background: var(--danger); }
    .msg { margin-top: 8px; font-size: 13px; font-weight: 700; min-height: 18px; }
    .item {
      background: var(--bg);
      border: 1px solid var(--border);
      border-radius: 12px;
      padding: 11px 13px;
      margin-top: 8px;
    }
    .item-top { display: flex; justify-content: space-between; font-size: 13px; color: var(--muted); }
    .item p { margin: 6px 0 4px; font-size: 14px; color: #f8fafc; }
    .item small { color: #60a5fa; }
    .log-row {
      background: var(--bg);
      border-right: 3px solid var(--accent);
      padding: 8px 11px;
      border-radius: 8px;
      margin-top: 7px;
      font-size: 13px;
      color: #e2e8f0;
    }
    .empty { color: var(--muted); font-size: 13px; padding: 8px 0; }
  </style>
</head>
<body>
  <header class="topbar">
    <div class="top-right">
      <button type="button" class="dots-btn" onclick="toggleMenu()" aria-label="القائمة">⋮</button>
      <div>
        <h1 class="title">لوحة تحكم البوت</h1>
    
