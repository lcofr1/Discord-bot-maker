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
  PermissionFlagsBits,
} = require('discord.js');

const app = express();
const PORT = process.env.PORT || 3000;
const TOKEN = process.env.DISCORD_TOKEN;

if (!TOKEN) {
  console.error('❌ DISCORD_TOKEN غير موجود في متغيرات البيئة.');
  process.exit(1);
}

const client = new Client({
  intents: [
    GatewayIntentBits.Guilds,
    GatewayIntentBits.GuildMembers,
    GatewayIntentBits.GuildMessages,
  ],
});

const BOT_TYPES = {
  ticket: 'Ticket System (تذاكر)',
  mod_welcome: 'Moderation + Welcome (إدارة + ترحيب)',
  moderation: 'Moderation Only (إدارة فقط)',
  welcome: 'Welcome Only (ترحيب فقط)',
};

function sanitizeSlug(name) {
  const cleaned = String(name || 'custom-bot')
    .toLowerCase()
    .replace(/[^a-z0-9-_]/g, '-')
    .replace(/-+/g, '-')
    .replace(/^-|-$/g, '');
  return cleaned || 'custom-bot';
}

function escapeSingleQuote(str) {
  return String(str || '').replace(/\\/g, '\\\\').replace(/'/g, "\\'");
}

function buildGeneratedFiles(botName, type) {
  const safeName = String(botName || 'CustomBot').trim() || 'CustomBot';
  const pkgName = sanitizeSlug(safeName);
  const escapedName = escapeSingleQuote(safeName);

  const pkgJson = {
    name: pkgName,
    version: '1.0.0',
    description: `${safeName} - Generated Discord Bot`,
    main: 'index.js',
    scripts: {
      start: 'node index.js',
    },
    dependencies: {
      'discord.js': '^14.16.3',
      dotenv: '^16.4.5',
    },
  };

  const isTicket = type === 'ticket';
  const isMod = type === 'mod_welcome' || type === 'moderation';
  const isWelcome = type === 'mod_welcome' || type === 'welcome';

  const lines = [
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
          "  new SlashCommandBuilder().setName('ticket').setDescription('إرسال لوحة فتح التذاكر').toJSON(),",
        ]
      : []),
    ...(isMod
      ? [
          "  new SlashCommandBuilder().setName('ban').setDescription('حظر عضو').addUserOption((o) => o.setName('user').setDescription('العضو').setRequired(true)).addStringOption((o) => o.setName('reason').setDescription('السبب')).setDefaultMemberPermissions(PermissionFlagsBits.BanMembers).toJSON(),",
          "  new SlashCommandBuilder().setName('kick').setDescription('طرد عضو').addUserOption((o) => o.setName('user').setDescription('العضو').setRequired(true)).addStringOption((o) => o.setName('reason').setDescription('السبب')).setDefaultMemberPermissions(PermissionFlagsBits.KickMembers).toJSON(),",
        ]
      : []),
    "  new SlashCommandBuilder().setName('ping').setDescription('فحص سرعة استجابة البوت').toJSON(),",
    '];',
    '',
    'client.once(Events.ClientReady, async (c) => {',
    `  console.log('${escapedName} is online as', c.user.tag);`,
    "  const rest = new REST({ version: '10' }).setToken(TOKEN);",
    '  await rest.put(Routes.applicationCommands(c.user.id), { body: commands });',
    '});',
    '',
    ...(isWelcome
      ? [
          'client.on(Events.GuildMemberAdd, async (member) => {',
          '  const channel = member.guild.systemChannel;',
          '  if (!channel) return;',
          `  await channel.send('أهلاً بك يا ' + member.user.username + ' في **' + member.guild.name + '** (' + '${escapedName}' + ')');`,
          '});',
          '',
        ]
      : []),
    'client.on(Events.InteractionCreate, async (i) => {',
    '  if (i.isChatInputCommand()) {',
    "    if (i.commandName === 'ping') {",
    "      return i.reply({ content: 'Pong! ' + client.ws.ping + 'ms', ephemeral: true });",
    '    }',
    ...(isTicket
      ? [
          "    if (i.commandName === 'ticket') {",
          "      const emb = new EmbedBuilder().setTitle('نظام التذاكر - " + escapedName + "').setDescription('اضغط على الزر لفتح تذكرة دعم جديدة').setColor(0x5865f2);",
          "      const row = new ActionRowBuilder().addComponents(new ButtonBuilder().setCustomId('open_ticket').setLabel('فتح تذكرة').setStyle(ButtonStyle.Primary));",
          '      return i.reply({ embeds: [emb], components: [row] });',
          '    }',
        ]
      : []),
    ...(isMod
      ? [
          "    if (i.commandName === 'ban') {",
          "      const target = i.options.getMember('user');",
          "      const reason = i.options.getString('reason') || 'لم يُذكر سبب';",
          "      if (!target || !target.bannable) return i.reply({ content: 'لا يمكن حظر هذا العضو.', ephemeral: true });",
          '      await target.ban({ reason });',
          "      return i.reply({ content: 'تم حظر ' + target.user.tag + ' | السبب: ' + reason });",
          '    }',
          "    if (i.commandName === 'kick') {",
          "      const target = i.options.getMember('user');",
          "      const reason = i.options.getString('reason') || 'لم يُذكر سبب';",
          "      if (!target || !target.kickable) return i.reply({ content: 'لا يمكن طرد هذا العضو.', ephemeral: true });",
          '      await target.kick(reason);',
          "      return i.reply({ content: 'تم طرد ' + target.user.tag + ' | السبب: ' + reason });",
          '    }',
        ]
      : []),
    '  }',
    ...(isTicket
      ? [
          "  if (i.isButton() && i.customId === 'open_ticket') {",
          '    const existing = i.guild.channels.cache.find((ch) => ch.name === "ticket-" + i.user.id);',
          "    if (existing) return i.reply({ content: 'لديك تذكرة مفتوحة بالفعل: ' + existing.toString(), ephemeral: true });",
          '    const ch = await i.guild.channels.create({',
          '      name: "ticket-" + i.user.id,',
          '      type: ChannelType.GuildText,',
          '      permissionOverwrites: [',
          '        { id: i.guild.roles.everyone.id, deny: [PermissionFlagsBits.ViewChannel] },',
          '        { id: i.user.id, allow: [PermissionFlagsBits.ViewChannel, PermissionFlagsBits.SendMessages] },',
          '      ],',
          '    });',
          "    return i.reply({ content: 'تم إنشاء تذكرتك: ' + ch.toString(), ephemeral: true });",
          '  }',
        ]
      : []),
    '});',
    '',
    'client.login(TOKEN);',
  ];

  return {
    indexJs: lines.join('\n'),
    packageJson: JSON.stringify(pkgJson, null, 2),
  };
}

const makerCommand = new SlashCommandBuilder()
  .setName('makebot')
  .setDescription('توليد ملفات بوت ديسكورد (لمالك السيرفر فقط)')
  .addStringOption((opt) =>
    opt.setName('name').setDescription('اسم البوت الجديد').setRequired(true)
  )
  .addStringOption((opt) =>
    opt
      .setName('type')
      .setDescription('نوع مزايا البوت')
      .setRequired(true)
      .addChoices(
        { name: 'Ticket System (تذاكر)', value: 'ticket' },
        { name: 'Moderation + Welcome (إدارة + ترحيب)', value: 'mod_welcome' },
        { name: 'Moderation Only (إدارة فقط)', value: 'moderation' },
        { name: 'Welcome Only (ترحيب فقط)', value: 'welcome' }
      )
  );

client.once(Events.ClientReady, async (readyClient) => {
  console.log(`✅ Bot Maker ready: ${readyClient.user.tag}`);
  try {
    const rest = new REST({ version: '10' }).setToken(TOKEN);
    await rest.put(Routes.applicationCommands(readyClient.user.id), {
      body: [makerCommand.toJSON()],
    });
    console.log('✅ Slash command /makebot registered.');
  } catch (err) {
    console.error('❌ Failed to register slash command:', err);
  }
});

client.on(Events.InteractionCreate, async (interaction) => {
  if (!interaction.isChatInputCommand()) return;
  if (interaction.commandName !== 'makebot') return;

  try {
    if (!interaction.guild || interaction.user.id !== interaction.guild.ownerId) {
      return interaction.reply({
        content: '❌ هذا الأمر متاح **لمالك السيرفر فقط**.',
        ephemeral: true,
      });
    }

    const botName = interaction.options.getString('name', true);
    const type = interaction.options.getString('type', true);
    const files = buildGeneratedFiles(botName, type);

    const indexAttachment = new AttachmentBuilder(
      Buffer.from(files.indexJs, 'utf8'),
      { name: 'index.js' }
    );

    const pkg
    
