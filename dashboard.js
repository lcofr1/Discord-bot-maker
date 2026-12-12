const express = require('express');
const {
  ChannelType,
  EmbedBuilder,
  ActionRowBuilder,
  ButtonBuilder,
  ButtonStyle,
  PermissionFlagsBits,
} = require('discord.js');

const esc = (s) =>
  String(s || '')
    .replace(/&/g, '&amp;')
    .replace(/</g, '&lt;')
    .replace(/>/g, '&gt;')
    .replace(/"/g, '&quot;');

function pushLog(state, text) {
  state.modLogs = state.modLogs || [];
  const t = new Date().toLocaleTimeString('en-GB', { hour: '2-digit', minute: '2-digit' });
  state.modLogs.unshift(`[${t}] ${text}`); if (state.modLogs.length > 30) state.modLogs.pop(); }  function registerDashboard(client, state) { const app = express(); const PORT = process.env.PORT \vert{}\vert{} 3000;  state.cfg = state.cfg \vert{}\vert{} {}; state.ratings = state.ratings \vert{}\vert{} []; state.modLogs = state.modLogs \vert{}\vert{} [];  app.use(express.json());  // جلب بيانات السيرفر والحالة الحية app.get('/api/state', (req, res) => { const guild = client.guilds.cache.first(); const textChannels = guild ? guild.channels.cache .filter((c) => c.type === ChannelType.GuildText) .map((c) => ({ id: c.id, name: c.name })) : []; const voiceChannels = guild ? guild.channels.cache .filter((c) => c.type === ChannelType.GuildVoice) .map((c) => ({ id: c.id, name: c.name })) : []; const roles = guild ? guild.roles.cache .filter((r) => !r.managed && r.id !== guild.id) .map((r) => ({ id: r.id, name: r.name })) : [];  const avgRating = state.ratings.length > 0 ? (state.ratings.reduce((acc, item) => acc + Number(item.stars \vert{}\vert{} 0), 0) / state.ratings.length).toFixed(1) : '0.0';  res.json({ online: Boolean(client.user), tag: client.user ? client.user.tag : 'جاري التشغيل...', ping: client.ws.ping \vert{}\vert{} 0, guildsCount: client.guilds.cache.size, membersCount: guild ? guild.memberCount \vert{}\vert{} 0 : 0, avgRating, textChannels, voiceChannels, roles, cfg: state.cfg, ratings: state.ratings, modLogs: state.modLogs, }); });  // 1. حفظ إعدادات التكتات والترحيب app.post('/api/tickets/settings', (req, res) => { const b = req.body \vert{}\vert{} {}; if (typeof b.channelId === 'string') state.cfg.channelId = b.channelId; if (typeof b.roleId === 'string') state.cfg.roleId = b.roleId; if (typeof b.title === 'string' && b.title.trim()) state.cfg.title = b.title.trim(); if (typeof b.desc === 'string' && b.desc.trim()) state.cfg.desc = b.desc.trim(); if (typeof b.welcome === 'string' && b.welcome.trim()) state.cfg.welcome = b.welcome.trim(); if (typeof b.welcomeChannelId === 'string') state.cfg.welcomeChannelId = b.welcomeChannelId; if (typeof b.welcomeMsg === 'string' && b.welcomeMsg.trim()) state.cfg.welcomeMsg = b.welcomeMsg.trim();  pushLog(state, 'تم تحديث إعدادات التذاكر والترحيب من لوحة التحكم.'); res.json({ ok: true }); });  // إرسال لوحة التذاكر إلى روم محدد app.post('/api/tickets/deploy', async (req, res) => { try { const guild = client.guilds.cache.first(); if (!guild) return res.status(400).json({ ok: false, error: 'السيرفر غير متاح.' });  const targetId = (req.body && req.body.channelId) \vert{}\vert{} state.cfg.channelId; const ch = targetId ? await guild.channels.fetch(targetId).catch(() => null) : null; if (!ch \vert{}\vert{} !ch.isTextBased()) { return res.status(400).json({ ok: false, error: 'اختر روماً كتابياً صحيحاً لإرسال لوحة التذاكر.' }); }  const emb = new EmbedBuilder() .setTitle(state.cfg.title \vert{}\vert{} 'التذاكر') .setDescription(state.cfg.desc \vert{}\vert{} 'اضغط على الزر لفتح تذكرة جديدة.') .setColor(0x5865f2);  const row = new ActionRowBuilder().addComponents( new ButtonBuilder().setCustomId('open_ticket').setLabel('فتح تذكرة').setStyle(ButtonStyle.Primary) );  await ch.send({ embeds: [emb], components: [row] }); pushLog(state, `تم إرسال لوحة التذاكر في #${ch.name}.`);
      res.json({ ok: true, msg: `تم إرسال لوحة التذاكر في #${ch.name}.` }); } catch (err) { res.status(500).json({ ok: false, error: err.message \vert{}\vert{} 'تعذر إرسال لوحة التذاكر.' }); } });  // 2. إضافة تقييم جديد app.post('/api/ratings/add', async (req, res) => { try { const { stars, comment, channelId, by } = req.body \vert{}\vert{} {}; const num = Number(stars); if (!num \vert{}\vert{} num < 1 \vert{}\vert{} num > 5) { return res.status(400).json({ ok: false, error: 'التقييم يجب أن يكون من 1 إلى 5.' }); }  const entry = { stars: num, comment: String(comment \vert{}\vert{} 'بدون تعليق').trim(), by: String(by \vert{}\vert{} 'لوحة التحكم').trim(), time: new Date().toLocaleTimeString('en-GB', { hour: '2-digit', minute: '2-digit' }), };  state.ratings.unshift(entry); if (state.ratings.length > 40) state.ratings.pop();  if (channelId) { const ch = await client.channels.fetch(channelId).catch(() => null); if (ch && ch.isTextBased()) { await ch.send({ content: `${'⭐'.repeat(num)} **(${num}/5)** —${entry.comment} *(بواسطة ${entry.by})*`, }); } }  pushLog(state, `تم تسجيل تقييم (${num}/5) من ${entry.by}.`); res.json({ ok: true, ratings: state.ratings }); } catch (err) { res.status(500).json({ ok: false, error: 'تعذر إضافة التقييم.' }); } });  // 3. إرسال رسالة إدارية app.post('/api/mod/send', async (req, res) => { try { const { channelId, message } = req.body \vert{}\vert{} {}; if (!channelId \vert{}\vert{} !String(message \vert{}\vert{} '').trim()) { return res.status(400).json({ ok: false, error: 'يجب اختيار الروم وكتابة نص الرسالة.' }); } const ch = await client.channels.fetch(channelId).catch(() => null); if (!ch \vert{}\vert{} !ch.isTextBased()) { return res.status(400).json({ ok: false, error: 'الروم المحدد غير صالح.' }); } await ch.send(String(message).trim()); pushLog(state, `تم إرسال رسالة إلى #${ch.name}.`);
      res.json({ ok: true, msg: `تم إرسال الرسالة إلى #${ch.name}.` }); } catch (err) { res.status(500).json({ ok: false, error: 'تعذر إرسال الرسالة.' }); } });  // تنفيذ الأوامر الإدارية الكاملة (سحب، تايم، إلغاء التايم، قفل، إلغاء القفل، طرد، باند، حذف) app.post('/api/mod/action', async (req, res) => { try { const guild = client.guilds.cache.first(); if (!guild) return res.status(400).json({ ok: false, error: 'السيرفر غير موجود.' });  const { action, userId, channelId, voiceChannelId, minutes, amount, reason } = req.body \vert{}\vert{} {}; const cleanReason = String(reason \vert{}\vert{} 'بدون سبب').trim();  if (action === 'clear') { const ch = await client.channels.fetch(channelId).catch(() => null); const amt = Number(amount); if (!ch \vert{}\vert{} !ch.bulkDelete \vert{}\vert{} !amt \vert{}\vert{} amt < 1 \vert{}\vert{} amt > 100) { return res.status(400).json({ ok: false, error: 'اختر روماً وعدد رسائل صحيح (1 - 100).' }); } const del = await ch.bulkDelete(amt, true); const msg = `تم حذف ${del.size} رسالة في #${ch.name}.`; pushLog(state, msg); return res.json({ ok: true, msg }); }  if (action === 'lock' \vert{}\vert{} action === 'unlock') { const ch = await client.channels.fetch(channelId).catch(() => null); if (!ch \vert{}\vert{} ch.type !== ChannelType.GuildText \vert{}\vert{} !ch.permissionOverwrites) { return res.status(400).json({ ok: false, error: 'اختر روماً كتابياً صحيحاً.' }); } const isLock = action === 'lock'; await ch.permissionOverwrites.edit(guild.roles.everyone, { SendMessages: isLock ? false : null, }); const msg = isLock ? `تم قفل #${ch.name}.` : `تم إلغاء قفل #${ch.name}.`; pushLog(state, msg); return res.json({ ok: true, msg }); }  if (!userId) return res.status(400).json({ ok: false, error: 'يرجى إدخال آيدي العضو (User ID).' }); const member = await guild.members.fetch(String(userId).trim()).catch(() => null); if (!member) return res.status(404).json({ ok: false, error: 'العضو غير موجود في السيرفر.' });  if (action === 'move') { const vCh = voiceChannelId ? await guild.channels.fetch(voiceChannelId).catch(() => null) : null; if (!vCh \vert{}\vert{} vCh.type !== ChannelType.GuildVoice) { return res.status(400).json({ ok: false, error: 'اختر الروم الصوتي المراد السحب إليه.' }); } if (!member.voice?.channel) { return res.status(400).json({ ok: false, error: 'العضو غير متواجد في أي روم صوتي حالياً.' }); } await member.voice.setChannel(vCh); const msg = `تم سحب ${member.user.tag} إلى ${vCh.name}.`; pushLog(state, msg); return res.json({ ok: true, msg }); }  if (action === 'timeout') { const mins = Number(minutes); if (!member.moderatable \vert{}\vert{} !mins \vert{}\vert{} mins < 1 \vert{}\vert{} mins > 40320) { return res.status(400).json({ ok: false, error: 'تعذر إعطاء التايم أوت أو المدة غير صحيحة (1 - 40320).' }); } await member.timeout(mins * 60 * 1000, cleanReason); const msg = `تم إعطاء ${member.user.tag} تايم أوت لمدة ${mins} دقيقة (${cleanReason}).`;
        pushLog(state, msg);
        return res.json({ ok: true, msg });
      }

      if (action === 'untimeout') {
        if (!member.moderatable) {
          return res.status(400).json({ ok: false, error: 'تعذر إلغاء التايم أوت عن هذا العضو.' });
        }
        await member.timeout(null, cleanReason || 'إلغاء التايم أوت');
        const msg = `تم إلغاء التايم أوت عن ${member.user.tag}.`; pushLog(state, msg); return res.json({ ok: true, msg }); }  if (action === 'kick') { if (!member.kickable) return res.status(400).json({ ok: false, error: 'تعذر طرد هذا العضو.' }); await member.kick(cleanReason); const msg = `تم طرد ${member.user.tag} (${cleanReason}).`; pushLog(state, msg); return res.json({ ok: true, msg }); }  if (action === 'ban') { if (!member.bannable) return res.status(400).json({ ok: false, error: 'تعذر حظر هذا العضو.' }); await member.ban({ reason: cleanReason }); const msg = `تم حظر ${member.user.tag} (${cleanReason}).`; pushLog(state, msg); return res.json({ ok: true, msg }); }  return res.status(400).json({ ok: false, error: 'إجراء غير معروف.' }); } catch (err) { res.status(500).json({ ok: false, error: err.message \vert{}\vert{} 'فشل تنفيذ الإجراء.' }); } });  app.get('/', (req, res) => { const guild = client.guilds.cache.first(); const statusText = client.user ? `متصل (${esc(client.user.tag)})` : 'جاري التشغيل...';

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
      --card-2: #131d33;
      --border: #1e293b;
      --text: #f8fafc;
      --muted: #94a3b8;
      --accent: #3b82f6;
      --accent-hover: #2563eb;
      --danger: #dc2626;
      --warn: #d97706;
      --success: #22c55e;
    }
    * { box-sizing: border-box; }
    body {
      margin: 0;
      font-family: system-ui, -apple-system, "Segoe UI", Tahoma, sans-serif;
      background: radial-gradient(circle at top right, #111c36 0%, var(--bg) 55%);
      color: var(--text);
      min-height: 100vh;
    }

    /* الشريط العلوي */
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
      transition: 0.2s;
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
    .refresh-btn:hover { background: #273549; }

    /* القائمة الجانبية */
    .backdrop {
      display: none;
      position: fixed;
      inset: 0;
      background
      
