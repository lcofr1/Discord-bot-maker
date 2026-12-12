require('dotenv').config();
const express = require('express');
const {
  Client,
  GatewayIntentBits,
  Events,
  SlashCommandBuilder,
  REST,
  Routes,
  AttachmentBuilder,
} = require('discord.js');

const app = express();
const PORT = process.env.PORT || 3000;
const TOKEN = process.env.DISCORD_TOKEN;

if (!TOKEN) {
  console.error('❌ DISCORD_TOKEN غير موجود في متغيرات البيئة.');
  process.exit(1);
}

const client = new Client({
  intents: [GatewayIntentBits.Guilds],
});

const TYPE_LABELS = {
  ticket: 'تذاكر فقط (Ticket)',
  moderation: 'إدارة فقط (Moderation)',
  welcome: 'ترحيب فقط (Welcome)',
  mod_welcome: 'إدارة + ترحيب',
};

function toSlug(text) {
  const s = String(text || 'custom-bot')
    .toLowerCase()
    .replace(/[^a-z0-9-_]/g, '-')
    .replace(/-+/g, '-')
    .replace(/^-|-$/g, '');
  return s || 'custom-bot';
}

function escapeStr(text) {
  return String(text || '').replace(/\\/g, '\\\\').replace(/'/g, "\\'");
}

function generateBotFiles(botName, mode) {
  const name = String(botName || 'CustomBot').trim() || 'CustomBot';
  const safeName = escapeStr(name);
  const pkgName = toSlug(name);

  const isTicket = mode === 'ticket';
  const isMod = mode === 'moderation' || mode === 'mod_welcome';
  const isWelcome = mode === 'welcome' || mode === 'mod_welcome';

  const pkgObj = {
    name: pkgName,
    version: '1.0.0',
    main: 'index.js',
    scripts: { start: 'node index.js' },
    dependencies: {
      'discord.js': '^14.16.3',
      dotenv: '^16.4.5',
    },
  };

  const code = [
    "require('dotenv').config();",
    "const { Client, GatewayIntentBits, Events, SlashCommandBuilder, REST, Routes, EmbedBuilder, ActionRowBuilder, ButtonBuilder, ButtonStyle, ChannelType, PermissionFlagsBits } = require('discord.js');",
    '',
    'const TOKEN = process.env.DISCORD_TOKEN;',
    "if (!TOKEN) { console.error('Missing DISCORD_TOKEN'); process.exit(1); }",
    '',
    'const client = new Client({',
    '  intents: [',
    '    GatewayIntentBits.Guilds,',
    ...(isWelcome ? ['    GatewayIntentBits.GuildMembers,'] : []),
    '  ],',
    '});',
    '',
    'const commands = [',
    ...(isTicket
      ? [
          "  new SlashCommandBuilder().setName('ticket').setDescription('إرسال زر فتح تذكرة').toJSON(),",
        ]
      : []),
    ...(isMod
      ? [
          "  new SlashCommandBuilder().setName('ban').setDescription('حظر عضو').addUserOption((o) => o.setName('user').setDescription('العضو').setRequired(true)).addStringOption((o) => o.setName('reason').setDescription('السبب')).setDefaultMemberPermissions(PermissionFlagsBits.BanMembers).toJSON(),",
          "  new SlashCommandBuilder().setName('kick').setDescription('طرد عضو').addUserOption((o) => o.setName('user').setDescription('العضو').setRequired(true)).addStringOption((o) => o.setName('reason').setDescription('السبب')).setDefaultMemberPermissions(PermissionFlagsBits.KickMembers).toJSON(),",
        ]
      : []),
    "  new SlashCommandBuilder().setName('ping').setDescription('فحص سرعة البوت').toJSON(),",
    '];',
    '',
    'client.once(Events.ClientReady, async (c) => {',
    `  console.log('${safeName} online:', c.user.tag);`,
    "  const rest = new REST({ version: '10' }).setToken(TOKEN);",
    '  await rest.put(Routes.applicationCommands(c.user.id), { body: commands });',
    '});',
    '',
    ...(isWelcome
      ? [
          'client.on(Events.GuildMemberAdd, async (member) => {',
          '  const ch = member.guild.systemChannel;',
          '  if (!ch) return;',
          `  await ch.send('أهلاً بك يا ' + member.user.username + ' في ' + member.guild.name);`,
          '});',
          '',
        ]
      : []),
    'client.on(Events.InteractionCreate, async (i) => {',
    '  if (i.isChatInputCommand()) {',
    "    if (i.commandName === 'ping') return i.reply({ content: 'Pong: ' + client.ws.ping + 'ms', ephemeral: true });",
    ...(isTicket
      ? [
          "    if (i.commandName === 'ticket') {",
          "      const emb = new EmbedBuilder().setTitle('تذاكر - " + safeName + "').setDescription('اضغط لفتح تذكرة').setColor(0x5865f2);",
          "      const row = new ActionRowBuilder().addComponents(new ButtonBuilder().setCustomId('open_ticket').setLabel('فتح تذكرة').setStyle(ButtonStyle.Primary));",
          '      return i.reply({ embeds: [emb], components: [row] });',
          '    }',
        ]
      : []),
    ...(isMod
      ? [
          "    if (i.commandName === 'ban') {",
          "      const target = i.options.getMember('user');",
          "      const reason = i.options.getString('reason') || 'بدون سبب';",
          "      if (!target || !target.bannable) return i.reply({ content: 'تعذر حظر العضو.', ephemeral: true });",
          '      await target.ban({ reason });',
          "      return i.reply({ content: 'تم حظر ' + target.user.tag + ' (' + reason + ')' });",
          '    }',
          "    if (i.commandName === 'kick') {",
          "      const target = i.options.getMember('user');",
          "      const reason = i.options.getString('reason') || 'بدون سبب';",
          "      if (!target || !target.kickable) return i.reply({ content: 'تعذر طرد العضو.', ephemeral: true });",
          '      await target.kick(reason);',
          "      return i.reply({ content: 'تم طرد ' + target.user.tag + ' (' + reason + ')' });",
          '    }',
        ]
      : []),
    '  }',
    ...(isTicket
      ? [
          "  if (i.isButton() && i.customId === 'open_ticket') {",
          '    const old = i.guild.channels.cache.find((c) => c.name === "ticket-" + i.user.id);',
          "    if (old) return i.reply({ content: 'لديك تذكرة مفتوحة: ' + old.toString(), ephemeral: true });",
          '    const ch = await i.
        
