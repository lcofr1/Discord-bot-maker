require('dotenv').config();
const express = require('express');
const {
  Client,
  GatewayIntentBits,
  Events,
  REST,
  Routes,
  SlashCommandBuilder,
  PermissionFlagsBits,
  EmbedBuilder,
  AttachmentBuilder,
  ActionRowBuilder,
  ButtonBuilder,
  ButtonStyle,
  ChannelType
} = require('discord.js');

const TOKEN = process.env.DISCORD_TOKEN || 'PUT_YOUR_BOT_TOKEN_HERE';
const WELCOME_CHANNEL_ID = process.env.WELCOME_CHANNEL_ID || '';
const PORT = process.env.PORT || 3000;

let botStatus = 'Starting';
let botTag = 'Not connected yet';

const client = new Client({
  intents: [
    GatewayIntentBits.Guilds,
    GatewayIntentBits.GuildMembers
  ]
});

function buildTicketBotCode(botName) {
  const title = (botName || 'TicketBot').replace(/['"]/g, '');
  return [
    "require('dotenv').config();",
    "const { Client, GatewayIntentBits, Events, REST, Routes, SlashCommandBuilder, PermissionFlagsBits, EmbedBuilder, ActionRowBuilder, ButtonBuilder, ButtonStyle, ChannelType } = require('discord.js');",
    "const TOKEN = process.env.DISCORD_TOKEN || '';",
    "const client = new Client({ intents: [GatewayIntentBits.Guilds] });",
    "const commands = [new SlashCommandBuilder().setName('ticket-panel').setDescription('Send ticket panel').setDefaultMemberPermissions(PermissionFlagsBits.Administrator)].map((c) => c.toJSON());",
    "client.once(Events.ClientReady, async (c) => {",
    "  console.log('Ticket bot ready:', c.user.tag);",
    "  const rest = new REST({ version: '10' }).setToken(TOKEN);",
    "  await rest.put(Routes.applicationCommands(c.user.id), { body: commands });",
    "});",
    "client.on(Events.InteractionCreate, async (i) => {",
    "  if (i.isChatInputCommand() && i.commandName === 'ticket-panel') {",
    "    const emb = new EmbedBuilder().setColor(0x5865f2).setTitle('" + title + " Tickets').setDescription('Click to open a ticket.');",
    "    const row = new ActionRowBuilder().addComponents(new ButtonBuilder().setCustomId('open_ticket').setLabel('Open Ticket').setStyle(ButtonStyle.Primary));",
    "    return i.reply({ embeds: [emb], components: [row] });",
    "  }",
    "  if (i.isButton() && i.customId === 'open_ticket' && i.guild) {",
    "    const oldCh = i.guild.channels.cache.find((c) => c.name === 'ticket-' + i.user.id);",
    "    if (oldCh) return i.reply({ content: 'Open ticket: ' + oldCh.toString(), ephemeral: true });",
    "    const ch = await i.guild.channels.create({ name: 'ticket-' + i.user.id, type: ChannelType.GuildText, permissionOverwrites: [{ id: i.guild.roles.everyone.id, deny: [PermissionFlagsBits.ViewChannel] }, { id: i.user.id, allow: [PermissionFlagsBits.ViewChannel, PermissionFlagsBits.SendMessages] }, { id: client.user.id, allow: [PermissionFlagsBits.ViewChannel, PermissionFlagsBits.SendMessages, PermissionFlagsBits.ManageChannels] }] });",
    "    const closeRow = new ActionRowBuilder().addComponents(new ButtonBuilder().setCustomId('close_ticket').setLabel('Close Ticket').setStyle(ButtonStyle.Danger));",
    "    await ch.send({ content: 'Ticket for ' + i.user.toString(), components: [closeRow] });",
    "    return i.reply({ content: 'Created ' + ch.toString(), ephemeral: true });",
    "  }",
    "  if (i.isButton() && i.customId === 'close_ticket' && i.channel) {",
    "    await i.reply('Closing...');",
    "    setTimeout(() => { i.channel.delete().catch(() => {}); }, 1500);",
    "  }",
    "});",
    "client.login(TOKEN);"
  ].join('\n');
}

function buildStandardBotCode(botName, mode) {
  const title = (botName || 'DiscordBot').replace(/['"]/g, '');
  const mod = mode === 'both' || mode === 'mod';
  const welcome = mode === 'both' || mode === 'welcome';
  const intents = welcome ? 'GatewayIntentBits.Guilds, GatewayIntentBits.GuildMembers' : 'GatewayIntentBits.Guilds';

  const cmds = mod
    ? [
        "new SlashCommandBuilder().setName('clear').setDescription('Clear messages').addIntegerOption((o)=>o.setName('amount').setDescription('1-100').setMinValue(1).setMaxValue(100).setRequired(true)).setDefaultMemberPermissions(PermissionFlagsBits.ManageMessages)",
        "new SlashCommandBuilder().setName('lock').setDescription('Lock channel').setDefaultMemberPermissions(PermissionFlagsBits.ManageChannels)",
        "new SlashCommandBuilder().setName('unlock').setDescription('Unlock channel').setDefaultMemberPermissions(PermissionFlagsBits.ManageChannels)",
        "new SlashCommandBuilder().setName('timeout').setDescription('Timeout member').addUserOption((o)=>o.setName('user').setDescription('Member').setRequired(true)).addIntegerOption((o)=>o.setName('minutes').setDescription('1-40320').setMinValue(1).setMaxValue(40320).setRequired(true)).addStringOption((o)=>o.setName('reason').setDescription('Reason')).setDefaultMemberPermissions(PermissionFlagsBits.ModerateMembers)",
        "new SlashCommandBuilder().setName('kick').setDescription('Kick member').addUserOption((o)=>o.setName('user').setDescription('Member').setRequired(true)).addStringOption((o)=>o.setName('reason').setDescription('Reason')).setDefaultMemberPermissions(PermissionFlagsBits.KickMembers)",
        "new SlashCommandBuilder().setName('ban').setDescription('Ban member').addUserOption((o)=>o.setName('user').setDescription('Member').setRequired(true)).addStringOption((o)=>o.setName('reason').setDescription('Reason')).setDefaultMemberPermissions(PermissionFlagsBits.BanMembers)"
      ].join(', ')
    : '';

  const runs = mod
    ? [
        "  if (i.commandName === 'clear') { const a = i.options.getInteger('amount', true); if (!i.channel || !('bulkDelete' in i.channel)) return i.reply({ content: 'Error', ephemeral: true }); const d = await i.channel.bulkDelete(a, true); return i.reply({ content: 'Deleted ' + d.size, ephemeral: true }); }",
        "  if (i.commandName === 'lock') { if (!i.guild || !i.channel || !('permissionOverwrites' in i.channel)) return i.reply({ content: 'Error', ephemeral: true }); await i.channel.permissionOverwrites.edit(i.guild.roles.everyone, { SendMessages: false }); return i.reply('Locked'); }",
        "  if (i.commandName === 'unlock') { if (!i.guild || !i.channel || !('permissionOverwrites' in i.channel)) return i.reply({ content: 'Error', ephemeral: true }); await i.channel.permissionOverwrites.edit(i.guild.roles.everyone, { SendMessages: null }); return i.reply('Unlocked'); }",
        "  if (i.commandName === 'timeout') { if (!i.guild) return; const u = i.options.getUser('user', true); const m = i.options.getInteger('minutes', true); const r = i.options.getString('reason') || 'None'; const mem = await i.guild.members.fetch(u.id).catch(()=>null); if (!mem || !mem.moderatable) return i.reply({ content: 'No perm', ephemeral: true }); await mem.timeout(m*60000, r); return i.reply('Timeout ' + u.tag); }",
        "  if (i.commandName === 'kick') { if (!i.guild) return; const u = i.options.getUser('user', true); const r = i.options.getString('reason') || 'None'; const mem = await i.guild.members.fetch(u.id).catch(()=>null); if (!mem || !mem.kickable) return i.reply({ content: 'No perm', ephemeral: true }); await mem.kick(r); return i.reply('Kicked ' + u.tag); }",
        "  if (i.commandName === 'ban') { if (!i.guild) return; const u = i.options.getUser('user', true); const r = i.options.getString('reason') || 'None'; const mem = await i.guild.members.fetch(u.id).catch(()=>null); if (mem && !mem.bannable) return i.reply({ content: 'No perm', ephemeral: true }); await i.guild.members.ban(u.id, { reason: r }); return i.reply('Banned ' + u.tag); }"
      ].join('\n')
    : '';

  const wel = welcome
    ? [
        "client.on(Events.GuildMemberAdd, async (member) => {",
        "  if (!WELCOME_CHANNEL_ID) return;",
        "  const ch = member.guild.channels.cache.get(WELCOME_CHANNEL_ID);",
        "  if (!ch || !ch.isTextBased()) return;",
        "  const emb = new EmbedBuilder().setColor(0x5865f2).setTitle('" + title + "').setDescription('Welcome ' + member.user.username);",
        "  await ch.send({ embeds: [emb] });",
        "});"
      ].join('\n')
    : '';

  return [
    "require('dotenv').config();",
    "const { Client, GatewayIntentBits, Events, REST, Routes, SlashCommandBuilder, PermissionFlagsBits, EmbedBuilder } = require('discord.js');",
    "const TOKEN = process.env.DISCORD_TOKEN || '';",
    "const WELCOME_CHANNEL_ID = process.env.WELCOME_CHANNEL_ID || '';",
    "const client = new Client({ intents: [" + intents + "] });",
    "const commands = [" + cmds + "].map((c) => c.toJSON());",
    "client.once(Events.ClientReady, async (c) => {",
    "  console.log('Bot ready:', c.user.tag);",
    "  const rest = new REST({ version: '10' }).setToken(TOKEN);",
    "  await rest.put(Routes.applicationCommands(c.user.id), { body: commands });",
    "});",
    "client.on(Events.InteractionCreate, async (i) => {",
    "  if (!i.isChatInputCommand()) return;",
    "  try {",
    runs,
    "  } catch (e) { console.error(e); }",
    "});",
    wel,
    "client.login(TOKEN);"
  ].join('\n');
}

function generateBotPackage(botName, mode) {
  const cleanName = (botName || 'DiscordBot').trim() || 'DiscordBot';
  const indexJs = mode === 'ticket' ? buildTicketBotCode(cleanName) : buildStandardBotCode(cleanName, mode);
  const packageJson = JSON.stringify(
    {
      name: cleanName.toLowerCase().replace(/[^a-z0-9-_]/g, '-') || 'discord-bot',
      version: '1.0.0',
      main: 'index.js',
      scripts: { start: 'node index.js' },
      dependencies: { 'discord.js': '^14.16.3', dotenv: '^16.4.5' }
    },
    null,
    2
  );
  const envExample = 'DISCORD_TOKEN=\nWELCOME_CHANNEL_ID=\n';
  return { indexJs, packageJson, envExample };
}

const commands = [
  new SlashCommandBuilder().setName('clear').setDescription('Clear messages').addIntegerOption((o) => o.setName('amount').setDescription('1-100').setMinValue(1).setMaxValue(100).setRequired(true)).setDefaultMemberPermissions(PermissionFlagsBits.ManageMessages),
  new SlashCommandBuilder().setName('lock').setDescription('Lock channel').setDefaultMemberPermissions(PermissionFlagsBits.ManageChannels),
  new SlashCommandBuilder().setName('unlock').setDescription('Unlock channel').setDefaultMemberPermissions(PermissionFlagsBits.ManageChannels),
  new SlashCommandBuilder().setName('timeout').setDescription('Timeout member').addUserOption((o) => o.setName('user').setDescription('Member').setRequired(true)).addIntegerOption((o) => o.setName('minutes').setDescription('1-40320').setMinValue(1).setMaxValue(40320).setRequired(true)).addStringOption((o) => o.setName('reason').setDescription('Reason')).setDefaultMemberPermissions(PermissionFlagsBits.ModerateMembers),
  new SlashCommandBuilder().setName('kick').setDescription('Kick member').addUserOption((o) => o.setName('user').setDescription('Member').setRequired(true)).addStringOption((o) => o.setName('reason').setDescription('Reason')).setDefaultMemberPermissions(PermissionFlagsBits.KickMembers),
  new SlashCommandBuilder().setName('ban').setDescription('Ban member').addUserOption((o) => o.setName('user').setDescription('Member').setRequired(true)).addStringOption((o) => o.setName('reason').setDescription('Reason')).setDefaultMemberPermissions(PermissionFlagsBits.BanMembers),
  new SlashCommandBuilder()
    .setName('makebot')
    .setDescription('Generate bot files')
    .addStringOption((o) => o.setName('name').setDescription('Bot name').setRequired(true))
    .addStringOption((o) =>
      o.setName('features').setDescription('Features').setRequired(true).addChoices(
        { name: 'Moderation + Welcome', value: 'both' },
        { name: 'Moderation Only', value: 'mod' },
        { name: 'Welcome Only', value: 'welcome' },
        { name: 'Ticket System', value: 'ticket' }
      )
    )
].map((c) => c.toJSON());

client.once(Events.ClientReady, async (readyClient) => {
  botStatus = 'Online';
  botTag = readyClient.user.tag;
  console.log('Bot ready:', readyClient.user.tag);
  try {
    const rest = new REST({ version: '10' }).setToken(TOKEN);
    await rest.put(Routes.applicationCommands(readyClient.user.id), { body: commands });
    console.log('Slash commands registered.');
  } catch (err) {
    console.error('Register error:', err.message);
  }
});

client.on(Events.InteractionCreate, async (interaction) => {
  if (!interaction.isChatInputCommand()) return;
  try {
    if (interaction.commandName === 'makebot') {
      const name = interaction.options.getString('name', true);
      const features = interaction.options.getString('features', true);
      const { indexJs, packageJson, envExample } = generateBotPackage(name, features);

      await interaction.reply({
        content: 'Generated files for ' + name,
        files: [
          new AttachmentBuilder(Buffer.from(indexJs, 'utf8'), { name: 'index.js' }),
          new AttachmentBuilder(Buffer.from(packageJson, 'utf8'), { name: 'package.json' }),
          new AttachmentBuilder(Buffer.from(envExample, 'utf8'), { name: '.env.example' })
        ]
      });
      return;
    }

    if (interaction.commandName === 'clear') {
      const amount = interaction.options.getInteger('amount', true);
      if (!interaction.channel || !('bulkDelete' in interaction.channel)) return interaction.reply({ content: 'Cannot clear here.', ephemeral: true });
      const deleted = await interaction.channel.bulkDelete(amount, true);
      return interaction.reply({ content: 'Cleared ' + deleted.size + ' messages.', ephemeral: true });
    }

    if (interaction.commandName === 'lock') {
      if (!interaction.guild || !interaction.channel || !('permissionOverwrites' in interaction.channel)) return interaction.reply({ content: 'Cannot lock here.', ephemeral: true });
      await interaction.channel.permissionOverwrites.edit(interaction.guild.roles.everyone, { SendMessages: false });
      return interaction.reply('Channel locked.');
    }

    if (interaction.commandName === 'unlock') {
      if (!interaction.guild || !interaction.channel || !('permissionOverwrites' in interaction.channel)) return interaction.reply({ content: 'Cannot unlock here.', ephemeral: true });
      await interaction.channel.permissionOverwrites.edit(interaction.guild.roles.everyone, { SendMessages: null });
      return interaction.reply('Channel unlocked.');
    }

    if (interaction.commandName === 'timeout') {
      if (!interaction.guild) return;
      const targetUser = interaction.options.getUser('user', true);
      const minutes = interaction.options.getInteger('minutes', true);
      const reason = interaction.options.getString('reason') || 'No reason';
      const member = await interaction.guild.members.fetch(targetUser.id).catch(() => null);
      if (!member || !member.moderatable) return interaction.reply({ content: 'Cannot timeout member.', ephemeral: true });
      await member.timeout(minutes * 60 * 1000, reason);
      return interaction.reply('Timed out ' + targetUser.tag + ' for ' + minutes + 'm. Reason: ' + reason);
    }

    if (interaction.commandName === 'kick') {
      if (!interaction.guild) return;
      const targetUser = interaction.options.getUser('user', true);
      const reason = interaction.options.getString('reason') || 'No reason';
      const member = await interaction.guild.members.fetch(targetUser.id).catch(() => null);
      if (!member || !member.kickable) return interaction.reply({ content: 'Cannot kick member.', ephemeral: true });
      await member.kick(reason);
      return interaction.reply('Kicked ' + targetUser.tag + '. Reason: ' + reason);
    }

    if (interaction.commandName === 'ban') {
      if (!interaction.guild) return;
      const targetUser = interaction.options.getUser('user', true);
      const reason = interaction.options.getString('reason') || 'No reason';
      const member = await interaction.guild.members.fetch(targetUser.id).catch(() => null);
      if (member && !member.bannable) return interaction.reply({ content: 'Cannot ban member.', ephemeral: true });
      await interaction.guild.members.ban(targetUser.id, { reason });
      return interaction.reply('Banned ' + targetUser.tag + '. Reason: ' + reason);
    }
  } catch (err) {
    console.error(err);
    if (!interaction.replied && !interaction.deferred) {
      await interaction.reply({ content: 'Error executing command.', ephemeral: true }).catch(() => {});
    }
  }
});

client.on(Events.GuildMemberAdd, async (member) => {
  if (!WELCOME_CHANNEL_ID) return;
  const channel = member.guild.channels.cache.get(WELCOME_CHANNEL_ID);
  if (!channel || !channel.isTextBased()) return;
  const embed = new EmbedBuilder()
    .setColor(0x5865f2)
    .setTitle('Welcome')
    .setDescription('Welcome ' + member.user.username + '!')
    .setThumbnail(member.user.displayAvatarURL());
  await channel.send({ embeds: [embed] });
});

const app = express();
app.use(express.json());

const dashboardHtml = [
  '<!doctype html>',
  '<html lang="ar" dir="rtl">',
  '<head>',
  '<meta charset="utf-8" />',
  '<meta name="viewport" content="width=device-width,initial-scale=1" />',
  '<title>Bot Maker Dashboard</title>',
  '<style>',
  'body{font-family:sans-serif;background:#11131a;color:#f3f4f6;margin:0;padding:20px}',
  '.box{max-width:520px;margin:auto;background:#1b1f2b;padding:20px;border-radius:12px}',
  'input,select,button{width:100%;padding:10px;margin-top:10px;border-radius:8px;border:0;font-size:15px;box-sizing:border-box}',
  'input,select{background:#262c3d;color:#fff}',
  'button{background:#5865f2;color:#fff;font-weight:bold;cursor:pointer}',
  '.status{background:#12151e;padding:12px;border-radius:8px;margin-bottom:14px;font-size:14px}',
  'pre{background:#0e1017;padding:12px;border-radius:8px;overflow:auto;max-height:240px;font-size:12px;direction:ltr;text-align:left}',
  '</style>',
  '</head>',
  '<body>',
  '<div class="box">',
  '<h2>لوحة تحكم صانع البوتات</h2>',
  '<div class="status" id="statusBox">جاري تحميل الحالة...</div>',
  '<label>اسم البوت</label>',
  '<input id="botName" value="SupportBot" />',
  '<label>المزايا</label>',
  '<select id="features">',
  '<option value="ticket">Ticket System (تذاكر)</option>',
  '<option value="both">Moderation + Welcome</option>',
  '<option value="mod">Moderation Only</option>',
  '<option value="welcome">Welcome Only</option>',
  '</select>',
  '<button onclick="gen()">توليد الكود</button>',
  '<h3>index.js</h3>',
  '<pre id="outIndex"></pre>',
  '<h3>package.json</h3>',
  '<pre id="outPkg"></pre>',
  '</div>',
  '<script>',
  'async function loadStatus(){',
  '  const r = await fetch("/api/status");',
  '  const s = await r.json();',
  '  document.getElementById("statusBox").textContent = "الحالة: " + s.status + " | البوت: " + s.tag;',
  '}',
  'async function gen(){',
  '  const name = document.getElementById("botName").value;',
  '  const features = document.getElementById("features").value;',
  '  const r = await fetch("/api/generate",{method:"POST",headers:{"Content-Type":"application/json"},body:JSON.stringify({name,features})});',
  '  const data = await r.json();',
  '  document.getElementById("outIndex").textContent = data.indexJs || "";',
  '  document.getElementById("outPkg").textContent = data.packageJson || "";',
  '}',
  'loadStatus(); gen();',
  '</script>',
  '</body>',
  '</html>'
].join('\n');

app.get('/', (req, res) => {
  res.type('html').send(dashboardHtml);
});

app.get('/api/status', (req, res) => {
  res.json({ status: botStatus, tag: botTag });
});

app.post('/api/generate', (req, res) => {
  const { name, features } = req.body || {};
  res.json(generateBotPackage(name, features));
});

app.listen(PORT, () => {
  console.log('Dashboard listening on port', PORT);
});

client.login(TOKEN);
