require('dotenv').config();
const express = require('express');
const {
  Client,
  GatewayIntentBits,
  Events,
  SlashCommandBuilder,
  REST,
  Routes,
  EmbedBuilder,
  ActionRowBuilder,
  ButtonBuilder,
  ButtonStyle,
  ChannelType,
  PermissionFlagsBits,
} = require('discord.js');

const app = express();
const PORT = process.env.PORT || 3000;
const TOKEN = process.env.DISCORD_TOKEN;

if (!TOKEN) {
  console.error('❌ DISCORD_TOKEN غير موجود في متغيرات البيئة.');
  process.exit(1);
}

app.use(express.json());

const client = new Client({
  intents: [
    GatewayIntentBits.Guilds,
    GatewayIntentBits.GuildMembers,
    GatewayIntentBits.GuildMessages,
  ],
});

const settings = {
  ticketChannelId: '',
  ticketSupportRoleId: '',
  ticketPanelTitle: '🎫 نظام التذاكر',
  ticketPanelDesc: 'اضغط على الزر بالأسفل لفتح تذكرة خاصة.',
  ticketWelcomeMsg: 'أهلاً بك {user}، اكتب مشكلتك هنا.',
  feedbackEnabled: true,
  feedbackChannelId: '',
  sayRequireAdminApproval: true,
  sayDefaultChannelId: '',
  broadcastDefaultChannelId: '',
  broadcastIncludeDms: false,
};

const pendingSay = new Map();
const esc = (s) =>
  String(s || '')
    .replace(/&/g, '&amp;')
    .replace(/</g, '&lt;')
    .replace(/>/g, '&gt;')
    .replace(/"/g, '&quot;');
const sleep = (ms) => new Promise((r) => setTimeout(r, ms));

function getChannels() {
  const out = [];
  for (const g of client.guilds.cache.values()) {
    for (const c of g.channels.cache.values()) {
      if (c.type === ChannelType.GuildText) out.push({ id: c.id, name: c.name, guild: g.name });
    }
  }
  return out;
}

function getRoles() {
  const out = [];
  for (const g of client.guilds.cache.values()) {
    for (const r of g.roles.cache.values()) {
      if (!r.managed && r.id !== g.id) out.push({ id: r.id, name: r.name, guild: g.name });
    }
  }
  return out;
}

async function sendBroadcast(guild, text, targetCh) {
  let channelSent = false;
  let dmSent = 0;
  let dmFailed = 0;
  const emb = new EmbedBuilder().setTitle('📢 برودكاست').setDescription(text).setColor(0x5865f2).setTimestamp();

  if (targetCh && targetCh.isTextBased()) {
    await targetCh.send({ content: '@everyone', embeds: [emb], allowedMentions: { parse: ['everyone'] } });
    channelSent = true;
  }

  if (settings.broadcastIncludeDms && guild) {
    const members = await guild.members.fetch().catch(() => null);
    if (members) {
      for (const m of members.values()) {
        if (m.user.bot) continue;
        try {
          await m.send({ embeds: [emb] });
          dmSent += 1;
        } catch {
          dmFailed += 1;
        }
        await sleep(350);
      }
    }
  }
  return { channelSent, dmSent, dmFailed };
}

const commands = [
  new SlashCommandBuilder()
    .setName('ban')
    .setDescription('حظر عضو')
    .addUserOption((o) => o.setName('user').setDescription('العضو').setRequired(true))
    .addStringOption((o) => o.setName('reason').setDescription('السبب'))
    .setDefaultMemberPermissions(PermissionFlagsBits.BanMembers)
    .toJSON(),
  new SlashCommandBuilder()
    .setName('kick')
    .setDescription('طرد عضو')
    .addUserOption((o) => o.setName('user').setDescription('العضو').setRequired(true))
    .addStringOption((o) => o.setName('reason').setDescription('السبب'))
    .setDefaultMemberPermissions(PermissionFlagsBits.KickMembers)
    .toJSON(),
  new SlashCommandBuilder()
    .setName('timeout')
    .setDescription('إسكات مؤقت لعضو')
    .addUserOption((o) => o.setName('user').setDescription('العضو').setRequired(true))
    .addIntegerOption((o) => o.setName('minutes').setDescription('المدة بالدقائق').setMinValue(1).setMaxValue(40320).setRequired(true))
    .addStringOption((o) => o.setName('reason').setDescription('السبب'))
    .setDefaultMemberPermissions(PermissionFlagsBits.ModerateMembers)
    .toJSON(),
  new SlashCommandBuilder()
    .setName('clear')
    .setDescription('حذف رسائل')
    .addIntegerOption((o) => o.setName('amount').setDescription('العدد (1-100)').setMinValue(1).setMaxValue(100).setRequired(true))
    .setDefaultMemberPermissions(PermissionFlagsBits.ManageMessages)
    .toJSON(),
  new SlashCommandBuilder()
    .setName('ticket')
    .setDescription('إرسال بانل التذاكر')
    .addChannelOption((o) => o.setName('channel').setDescription('الروم').addChannelTypes(ChannelType.GuildText))
    .setDefaultMemberPermissions(PermissionFlagsBits.ManageChannels)
    .toJSON(),
  new SlashCommandBuilder()
    .setName('feedback')
    .setDescription('إرسال فيدباك')
    .addIntegerOption((o) => o.setName('rating').setDescription('التقييم (1-5)').setMinValue(1).setMaxValue(5).setRequired(true))
    .addStringOption((o) => o.setName('message').setDescription('الرسالة').setRequired(true))
    .addChannelOption((o) => o.setName('channel').setDescription('الروم').addChannelTypes(ChannelType.GuildText))
    .toJSON(),
  new SlashCommandBuilder()
    .setName('say')
    .setDescription('إرسال رسالة عبر البوت (تحتاج موافقة Administrator)')
    .addStringOption((o) => o.setName('message').setDescription('الرسالة').setRequired(true))
    .addChannelOption((o) => o.setName('channel').setDescription('الروم').addChannelTypes(ChannelType.GuildText))
    .toJSON(),
  new SlashCommandBuilder()
    .setName('broadcast')
    .setDescription('برودكاست للكل (Administrator فقط)')
    .addStringOption((o) => o.setName('message').setDescription('النص').setRequired(true))
    .addChannelOption((o) => o.setName('channel').setDescription('الروم').addChannelTypes(ChannelType.GuildText))
    .setDefaultMemberPermissions(PermissionFlagsBits.Administrator)
    .toJSON(),
];

client.once(Events.ClientReady, async (c) => {
  console.log(`✅ Online as ${c.user.tag}`);
  try {
    const rest = new REST({ version: '10' }).setToken(TOKEN);
    await rest.put(Routes.applicationCommands(c.user.id), { body: commands });
    console.log('✅ Commands registered');
  } catch (e) {
    console.error('❌ Register error:', e);
  }
});

client.on(Events.InteractionCreate, async (i) => {
  try {
    if (!i.guild) return;

    if (i.isChatInputCommand()) {
      if (i.commandName === 'ban') {
        const m = i.options.getMember('user');
        const reason = i.options.getString('reason') || 'بدون سبب';
        if (!m || !m.bannable) return i.reply({ content: '❌ لا يمكن حظر هذا العضو.', ephemeral: true });
        await m.ban({ reason });
        return i.reply({ content: `✅ تم حظر **${m.user.tag}** (${reason})` });
      }

      if (i.commandName === 'kick') {
        const m = i.options.getMember('user');
        const reason = i.options.getString('reason') || 'بدون سبب';
        if (!m || !m.kickable) return i.reply({ content: '❌ لا يمكن طرد هذا العضو.', ephemeral: true });
        await m.kick(reason);
        return i.reply({ content: `✅ تم طرد **${m.user.tag}** (${reason})` });
      }

      if (i.commandName === 'timeout') {
        const m = i.options.getMember('user');
        const mins = i.options.getInteger('minutes', true);
        const reason = i.options.getString('reason') || 'بدون سبب';
        if (!m || !m.moderatable) return i.reply({ content: '❌ لا يمكن إعطاء تايم أوت لهذا العضو.', ephemeral: true });
        await m.timeout(mins * 60 * 1000, reason);
        return i.reply({ content: `✅ تايم أوت لـ **${m.user.tag}** لمدة ${mins} دقيقة (${reason})` });
      }

      if (i.commandName === 'clear') {
        const amt = i.options.getInteger('amount', true);
        if (!i.channel || !i.channel.bulkDelete) return i.reply({ content: '❌ غير متاح هنا.', ephemeral: true });
        const del = await i.channel.bulkDelete(amt, true);
        return i.reply({ content: `🧹 تم حذف ${del.size} رسالة.`, ephemeral: true });
      }

      if (i.commandName === 'ticket') {
        const ch =
          i.options.getChannel('channel') ||
          (settings.ticketChannelId ? await i.guild.channels.fetch(settings.ticketChannelId).catch(() => null) : null) ||
          i.channel;
        if (!ch || !ch.isTextBased()) return i.reply({ content: '❌ روم غير صالح.', ephemeral: true });

        const emb = new EmbedBuilder()
          .setTitle(settings.ticketPanelTitle)
          .setDescription(settings.ticketPanelDesc)
          .setColor(0x5865f2);
        const row = new ActionRowBuilder().addComponents(
          new ButtonBuilder().setCustomId('open_ticket').setLabel('فتح تذكرة').setStyle(ButtonStyle.Primary)
        );
        await ch.send({ embeds: [emb], components: [row] });
        return i.reply({ content: `✅ تم إرسال البانل في ${ch.toString()}`, ephemeral: true });
      }

      if (i.commandName === 'feedback') {
        if (!settings.feedbackEnabled) return i.reply({ content: '⚠️ الفيدباك معطّل.', ephemeral: true });
        const rating = i.options.getInteger('rating', true);
        const msg = i.options.getString('message', true);
        const fallback = i.guild.channels.cache.find((c) => c.type === ChannelType.GuildText && c.name.includes('feedback'));
        const ch =
          i.options.getChannel('channel') ||
          (settings.feedbackChannelId ? await i.guild.channels.fetch(settings.feedbackChannelId).catch(() => null) : null) ||
          fallback ||
          i.channel;
        if (!ch || !ch.isTextBased()) return i.reply({ content: '❌ روم غير صالح.', ephemeral: true });

        const stars = '⭐'.repeat(rating) + '☆'.repeat(5 - rating);
        const emb = new EmbedBuilder()
          .setTitle('💬 فيدباك جديد')
          .addFields(
            { name: 'العضو', value: `${i.user.tag} (${i.user.toString()})`, inline: true },
            { name: 'التقييم', value: `${stars} (${rating}/5)`, inline: true },
            { name: 'الرسالة', value: msg }
          )
          .setColor(0xf59e0b)
          .setTimestamp();
        await ch.send({ embeds: [emb] });
        return i.reply({ content: `✅ تم إرسال الفيدباك إلى ${ch.toString()}`, ephemeral: true });
      }

      if (i.commandName === 'say') {
        const text = i.options.getString('message', true);
        const ch =
          i.options.getChannel('channel') ||
          (settings.sayDefaultChannelId ? await i.guild.channels.fetch(settings.sayDefaultChannelId).catch(() => null) : null) ||
          i.channel;
        if (!ch || !ch.isTextBased()) return i.reply({ content: '❌ روم غير صالح.', ephemeral: true });

        if (!settings.sayRequireAdminApproval) {
          await ch.send(text);
          return i.reply({ content: `✅ تم الإرسال إلى ${ch.toString()}`, ephemeral: true });
        }

        const id = i.id;
        pendingSay.set(id, { channelId: ch.id, message: text });
        const emb = new EmbedBuilder()
          .setTitle('📨 طلب إرسال عبر البوت')
          .setDescription('بانتظار موافقة عضو يملك **Administrator**.')
          .addFields(
            { name: 'المرسل', value: `${i.user.tag} (${i.user.toString()})`, inline: true },
            { name: 'الروم', value: `<#${ch.id}>`, inline: true },
            { name: 'الرسالة', value: text }
          )
          .setColor(0x3b82f6);
        const row = new ActionRowBuilder().addComponents(
          new ButtonBuilder().setCustomId(`say_ok:${id}`).setLabel('موافقة').setStyle(ButtonStyle.Success),
          new ButtonBuilder().setCustomId(`say_no:${id}`).setLabel('رفض').setStyle(ButtonStyle.Danger)
        );
        return i.reply({ embeds: [emb], components: [row] });
      }

      if (i.commandName === 'broadcast') {
        if (!i.memberPermissions || !i.memberPermissions.has(PermissionFlagsBits.Administrator)) {
          return i.reply({ content: '❌ لـ Administrator فقط.', ephemeral: true });
        }
        await i.deferReply({ ephemeral: true });
        const text = i.options.getString('message', true);
        const ch =
          i.options.getChannel('channel') ||
          (settings.broadcastDefaultChannelId ? await i.guild.channels.fetch(settings.broadcastDefaultChannelId).catch(() => null) : null) ||
          i.channel;
        const res = await sendBroadcast(i.guild, text, ch);
        return i.editReply({
          content: `✅ تم البرودكاست${ch ? ` في ${ch.toString()}` : ''}${
            settings.broadcastIncludeDms ? ` | خاص: ${res.dmSent} (فشل: ${res.dmFailed})` : ''
          }`,
        });
      }
    }

    if (i.isButton()) {
      if (i.customId === 'open_ticket') {
        const old = i.guild.channels.cache.find((c) => c.name === `ticket-${i.user.id}`);
        if (old) return i.reply({ content: `❌ لديك تذكرة مفتوحة: ${old.toString()}`, ephemeral: true });

        const overwrites = [
          { id: i.guild.roles.everyone.id, deny: [PermissionFlagsBits.ViewChannel] },
          { id: i.user.id, allow: [PermissionFlagsBits.ViewChannel, PermissionFlagsBits.SendMessages, PermissionFlagsBits.ReadMessageHistory] },
          { id: client.user.id, allow: [PermissionFlagsBits.ViewChannel, PermissionFlagsBits.SendMessages, PermissionFlagsBits.ManageChannels] },
        ];
        if (settings.ticketSupportRoleId) {
          overwrites.push({
            id: settings.ticketSupportRoleId,
            allow: [PermissionFlagsBits.ViewChannel, PermissionFlagsBits.SendMessages, PermissionFlagsBits.ReadMessageHistory],
          });
        }

        const tch = await i.guild.channels.create({
          name: `ticket-${i.user.id}`,
          type: ChannelType.GuildText,
          permissionOverwrites: overwrites,
        });

        const msg = settings.ticketWelcomeMsg.replaceAll('{user}', i.user.toString());
        const mention = [i.user.toString(), settings.ticketSupportRoleId ? `<@&${settings.ticketSupportRoleId}>` : ''].filter(Boolean).join(' ');
        const emb = new EmbedBuilder().setTitle('🎫 تذكرة جديدة').setDescription(msg).setColor(0x22c55e);
        const row = new ActionRowBuilder().addComponents(
          new ButtonBuilder().setCustomId('close_ticket').setLabel('إغلاق التذكرة').setStyle(ButtonStyle.Danger)
        );
        await tch.send({
          content: mention,
          embeds: [emb],
          components: [row],
          allowedMentions: { users: [i.user.id], roles: settings.ticketSupportRoleId ? [settings.ticketSupportRoleId] : [] },
        });
        return i.reply({ content: `✅ تم فتح التذكرة: ${tch.toString()}`, ephemeral: true });
      }

      if (i.customId === 'close_ticket') {
        await i.reply({ content: '🔒 جاري إغلاق التذكرة...', ephemeral: true });
        setTimeout(() => i.channel.delete().catch(() => {}), 1500);
        return;
      }

      if (i.customId.startsWith('say_ok:') || i.customId.startsWith('say_no:')) {
        if (!i.memberPermissions || !i.memberPermissions.has(PermissionFlagsBits.Administrator)) {
          return i.reply({ content: '❌ صلاحية Administrator مطلوبة.', ephemeral: true });
        }
        const [kind, id] = i.customId.split(':');
        const req = pendingSay.get(id);
        if (!req) return i.update({ content: '⚠️ الطلب منتهي.', components: [] });
        pendingSay.delete(id);

        if (kind === 'say_ok') {
          const dest = await i.guild.channels.fetch(req.channelId).catch(() => null);
          if (!dest || !dest.isTextBased()) return i.update({ content: '❌ الروم غير موجود.', components: [] });
          await dest.send(req.message);
          const emb = EmbedBuilder.from(i.message.embeds[0] || new EmbedBuilder())
            .setColor(0x22c55e)
            .addFields({ name: 'الحالة', value: `✅ تمت الموافقة بواسطة ${i.user.tag}` });
          return i.update({ embeds: [emb], components: [] });
        } else {
          const emb = EmbedBuilder.from(i.message.embeds[0] || new EmbedBuilder())
            .setColor(0xef4444)
            .addFields({ name: 'الحالة', value: `❌ مرفوض بواسطة ${i.user.tag}` });
          return i.update({ embeds: [emb], components: [] });
        }
      }
    }
  } catch (e) {
    console.error('❌ Interaction error:', e);
    const errMsg = { content: '❌ حدث خطأ أثناء التنفيذ.', ephemeral: true };
    if (i.replied || i.deferred) return i.followUp(errMsg).catch(() => {});
    return i.reply(errMsg).catch(() => {});
  }
});

app.post('/api/settings', (req, res) => {
  const b = req.body || {};
  if (typeof b.ticketChannelId === 'string') settings.ticketChannelId = b.ticketChannelId;
  if (typeof b.ticketSupportRoleId === 'string') settings.ticketSupportRoleId = b.ticketSupportRoleId;
  if (typeof b.ticketPanelTitle === 'string' && b.ticketPanelTitle.trim()) settings.ticketPanelTitle = b.ticketPanelTitle.trim();
  if (typeof b.ticketPanelDesc === 'string' && b.ticketPanelDesc.trim()) settings.ticketPanelDesc = b.ticketPanelDesc.trim();
  if (typeof b.ticketWelcomeMsg === 'string' && b.ticketWelcomeMsg.trim()) settings.ticketWelcomeMsg = b.ticketWelcomeMsg.trim();
  if (typeof b.feedbackEnabled === 'boolean') settings.feedbackEnabled = b.feedbackEnabled;
  if (typeof b.feedbackChannelId === 'string') settings.feedbackChannelId = b.feedbackChannelId;
  if (typeof b.sayRequireAdminApproval === 'boolean') settings.sayRequireAdminApproval = b.sayRequireAdminApproval;
  if (typeof b.sayDefaultChannelId === 'string') settings.sayDefaultChannelId = b.sayDefaultChannelId;
  if (typeof b.broadcastDefaultChannelId === 'string') settings.broadcastDefaultChannelId = b.broadcastDefaultChannelId;
  if (typeof b.broadcastIncludeDms === 'boolean') settings.broadcastIncludeDms = b.broadcastIncludeDms;
  res.json({ ok: true });
});

app.post('/api/broadcast', async (req, res) => {
  try {
    const text = String((req.body && req.body.message) || '').trim();
    const chId = String((req.body && req.body.channelId) || settings.broadcastDefaultChannelId || '').trim();
    if (!text) return res.status(400).json({ ok: false, error: 'اكتب نص البرودكاست' });
    const guild = client.guilds.cache.first() || null;
    const ch = chId ? await client.channels.fetch(chId).catch(() => null) : guild ? guild.channels.cache.find((c) => c.type === ChannelType.GuildText) || null : null;
    if (!ch && !settings.broadcastIncludeDms) return res.status(400).json({ ok: false, error: 'اختر روم أو فعّل الخاص' });
    const result = await sendBroadcast(guild, text, ch);
    res.json({ ok: true, result });
  } catch (e) {
    console.error('❌ Broadcast error:', e);
    res.status(500).json({ ok: false, error: 'فشل الإرسال' });
  }
});

app.get('/', (req, res) => {
  const status = client.user ? `متصل (${esc(client.user.tag)})` : 'جاري التشغيل...';
  const channels = getChannels();
  const roles = getRoles();
  const chOpts = (sel) => `<option value="">تلقائي</option>` + channels.map((c) => `<option value="${esc(c.id)}" ${c.id === sel ? 'selected' : ''}>#${esc(c.name)}</option>`).join('');
  const roleOpts = (sel) => `<option value="">بدون منشن</option>` + roles.map((r) => `<option value="${esc(r.id)}" ${r.id === sel ? 'selected' : ''}>@${esc(r.name)}</option>`).join('');

  res.type('html').send(`<!DOCTYPE html><html lang="ar" dir="rtl"><head><meta charset="UTF-8"/><meta name="viewport" content="width=device-width,initial-scale=1.0"/><title>لوحة التحكم</title>
  <style>
    body{margin:0;font-family:system-ui,sans-serif;background:#0e1015;color:#f3f4f6}
    .wrap{display:flex;min-height:100vh}.side{width:220px;background:#161922;border-left:1px solid #282e3f;padding:16px}
    .nav{width:100%;text-align:right;background:0;border:0;color:#9ca3af;padding:10px;border-radius:8px;cursor:pointer;margin-bottom:6px;font-weight:700}
    .nav.on,.nav:hover{background:#1d212d;color:#fff}.main{flex:1;padding:18px;max-width:860px}
    .card{display:none;background:#161922;border:1px solid #282e3f;border-radius:12px;padding:16px}.card.on{display:block}
    label{display:block;margin:10px 0 5px;color:#d1d5db;font-size:.9rem}
    input,select,textarea{width:100%;padding:10px;border-radius:8px;border:1px solid #282e3f;background:#1d212d;color:#fff}
    .row{display:flex;justify-content:space-between;align-items:center;background:#1d212d;padding:10px;border-radius:8px;margin-top:10px}
    .row input{width:auto}.btn{background:#5865f2;color:#fff;border:0;padding:10px 16px;border-radiu
