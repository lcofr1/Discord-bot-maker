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
  console.error('❌ DISCORD_TOKEN missing');
  process.exit(1);
}

app.use(express.json());

const client = new Client({
  intents: [GatewayIntentBits.Guilds, GatewayIntentBits.GuildMessages],
});

const cfg = {
  channelId: '',
  roleId: '',
  title: '🎫 نظام التذاكر',
  desc: 'اضغط على الزر لفتح تذكرة جديدة.',
  welcome: 'أهلاً بك {user}، اكتب مشكلتك هنا.',
};

const esc = (s) =>
  String(s || '')
    .replace(/&/g, '&amp;')
    .replace(/</g, '&lt;')
    .replace(/>/g, '&gt;')
    .replace(/"/g, '&quot;');

function getChannels() {
  const list = [];
  for (const g of client.guilds.cache.values()) {
    for (const c of g.channels.cache.values()) {
      if (c.type === ChannelType.GuildText) {
        list.push({ id: c.id, name: c.name });
      }
    }
  }
  return list;
}

function getRoles() {
  const list = [];
  for (const g of client.guilds.cache.values()) {
    for (const r of g.roles.cache.values()) {
      if (!r.managed && r.id !== g.id) {
        list.push({ id: r.id, name: r.name });
      }
    }
  }
  return list;
}

const commands = [
  new SlashCommandBuilder()
    .setName('ban')
    .setDescription('حظر عضو')
    .addUserOption((o) =>
      o.setName('user').setDescription('العضو').setRequired(true)
    )
    .addStringOption((o) =>
      o.setName('reason').setDescription('السبب')
    )
    .setDefaultMemberPermissions(PermissionFlagsBits.BanMembers)
    .toJSON(),

  new SlashCommandBuilder()
    .setName('kick')
    .setDescription('طرد عضو')
    .addUserOption((o) =>
      o.setName('user').setDescription('العضو').setRequired(true)
    )
    .addStringOption((o) =>
      o.setName('reason').setDescription('السبب')
    )
    .setDefaultMemberPermissions(PermissionFlagsBits.KickMembers)
    .toJSON(),

  new SlashCommandBuilder()
    .setName('timeout')
    .setDescription('تايم أوت لعضو')
    .addUserOption((o) =>
      o.setName('user').setDescription('العضو').setRequired(true)
    )
    .addIntegerOption((o) =>
      o
        .setName('minutes')
        .setDescription('المدة بالدقائق')
        .setMinValue(1)
        .setMaxValue(40320)
        .setRequired(true)
    )
    .addStringOption((o) =>
      o.setName('reason').setDescription('السبب')
    )
    .setDefaultMemberPermissions(PermissionFlagsBits.ModerateMembers)
    .toJSON(),

  new SlashCommandBuilder()
    .setName('clear')
    .setDescription('حذف رسائل')
    .addIntegerOption((o) =>
      o
        .setName('amount')
        .setDescription('العدد 1-100')
        .setMinValue(1)
        .setMaxValue(100)
        .setRequired(true)
    )
    .setDefaultMemberPermissions(PermissionFlagsBits.ManageMessages)
    .toJSON(),

  new SlashCommandBuilder()
    .setName('ticket')
    .setDescription('إرسال بانل التذاكر')
    .addChannelOption((o) =>
      o
        .setName('channel')
        .setDescription('الروم')
        .addChannelTypes(ChannelType.GuildText)
    )
    .setDefaultMemberPermissions(PermissionFlagsBits.ManageChannels)
    .toJSON(),
];

client.once(Events.ClientReady, async (c) => {
  console.log(`✅ Ready: ${c.user.tag}`);
  try {
    const rest = new REST({ version: '10' }).setToken(TOKEN);
    await rest.put(Routes.applicationCommands(c.user.id), { body: commands });
    console.log('✅ Commands registered');
  } catch (err) {
    console.error('❌ Register error:', err);
  }
});

client.on(Events.InteractionCreate, async (i) => {
  try {
    if (!i.guild) return;

    if (i.isChatInputCommand()) {
      if (i.commandName === 'ban') {
        const u = i.options.getUser('user', true);
        const m = await i.guild.members.fetch(u.id).catch(() => null);
        const reason = i.options.getString('reason') || 'بدون سبب';
        if (!m || !m.bannable) {
          return i.reply({ content: '❌ لا يمكن حظر هذا العضو.', ephemeral: true });
        }
        await m.ban({ reason });
        return i.reply({ content: `✅ تم حظر **${u.tag}** (${reason})` });
      }

      if (i.commandName === 'kick') {
        const u = i.options.getUser('user', true);
        const m = await i.guild.members.fetch(u.id).catch(() => null);
        const reason = i.options.getString('reason') || 'بدون سبب';
        if (!m || !m.kickable) {
          return i.reply({ content: '❌ لا يمكن طرد هذا العضو.', ephemeral: true });
        }
        await m.kick(reason);
        return i.reply({ content: `✅ تم طرد **${u.tag}** (${reason})` });
      }

      if (i.commandName === 'timeout') {
        const u = i.options.getUser('user', true);
        const m = await i.guild.members.fetch(u.id).catch(() => null);
        const mins = i.options.getInteger('minutes', true);
        const reason = i.options.getString('reason') || 'بدون سبب';
        if (!m || !m.moderatable) {
          return i.reply({ content: '❌ لا يمكن إعطاء تايم أوت لهذا العضو.', ephemeral: true });
        }
        await m.timeout(mins * 60 * 1000, reason);
        return i.reply({ content: `✅ تايم أوت لـ **${u.tag}** لمدة ${mins} دقيقة (${reason})` });
      }

      if (i.commandName === 'clear') {
        const amt = i.options.getInteger('amount', true);
        if (!i.channel || !i.channel.bulkDelete) {
          return i.reply({ content: '❌ غير متاح هنا.', ephemeral: true });
        }
        const del = await i.channel.bulkDelete(amt, true);
        return i.reply({ content: `🧹 تم حذف ${del.size} رسالة.`, ephemeral: true });
      }

      if (i.commandName === 'ticket') {
        const ch =
          i.options.getChannel('channel') ||
          (cfg.channelId
            ? await i.guild.channels.fetch(cfg.channelId).catch(() => null)
            : null) ||
          i.channel;
        if (!ch || !ch.isTextBased()) {
          return i.reply({ content: '❌ روم غير صالح.', ephemeral: true });
        }
        const emb = new EmbedBuilder()
          .setTitle(cfg.title)
          .setDescription(cfg.desc)
          .setColor(0x5865f2);
        const row = new ActionRowBuilder().addComponents(
          new ButtonBuilder
  
