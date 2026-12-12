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

  // التحقق الصارم: السماح لمالك السيرفر فقط
  if (!interaction.guild || interaction.user.id !== interaction.guild.ownerId) {
    return interaction.reply({
      content: '❌ هذا الأمر متاح **لمالك السيرفر فقط**.',
      ephemeral: true,
    });
  }

  const botName = interaction.options.getString('name', true);
  const type = interaction.options.getString('type', true);
  const files = buildGeneratedFiles(botName, type);

  const preview = files.indexJs.slice(0, 1400);
  const embed = new EmbedBuilder()
    .setTitle(`تم توليد بوت: ${botName}`)
    .setDescription(`**النوع:** ${BOT_TYPES[type] || type}\n**package.json:**\n\`\`\`json\n${files.packageJson}\n\`\`\``)
    .addFields({
      name: 'index.js (مقتطف)',
      value: `\`\`\`js\n${preview}${files.indexJs.length > 1400 ? '\n// ... انسخ الكود الكامل من الداشبورد' : ''}\n\`\`\``,
    })
    .setColor(0x5865f2);

  return interaction.reply({ embeds: [embed], ephemeral: true });
});

app.get('/', (req, res) => {
  const statusText = client.user
    ? `Online | البوت: ${client.user.tag}`
    : 'Starting...';

  const initialFiles = buildGeneratedFiles('SupportBot', 'ticket');

  res.type('html').send(`<!DOCTYPE html>
<html lang="ar" dir="rtl">
<head>
  <meta charset="UTF-8" />
  <meta name="viewport" content="width=device-width, initial-scale=1.0" />
  <title>Bot Maker Dashboard</title>
  <style>
    * { box-sizing: border-box; font-family: system-ui, -apple-system, sans-serif; }
    body { margin: 0; background: #0f1117; color: #f3f4f6; padding: 18px; }
    .container { max-width: 720px; margin: 0 auto; }
    h1 { margin: 0 0 14px; font-size: 1.5rem; }
    .status { background: #181b24; border: 1px solid #262b38; padding: 12px 14px; border-radius: 10px; margin-bottom: 16px; font-size: 0.95rem; }
    label { display: block; margin: 10px 0 6px; font-size: 0.92rem; color: #cbd5e1; }
    input, select { width: 100%; padding: 11px 12px; border-radius: 10px; border: 1px solid #2c3242; background: #181b24; color: #fff; font-size: 1rem; }
    button { width: 100%; margin-top: 14px; padding: 12px; border: 0; border-radius: 10px; background: #5865f2; color: #fff; font-size: 1rem; font-weight: 700; cursor: pointer; }
    button:hover { background: #4752c4; }
    h2 { margin: 22px 0 8px; font-size: 1.1rem; }
    pre { background: #141720; border: 1px solid #252a38; padding: 12px; border-radius: 10px; overflow-x: auto; direction: ltr; text-align: left; font-size: 0.85rem; line-height: 1.45; }
  </style>
</head>
<body>
  <div class="container">
    <h1>لوحة تحكم صانع البوتات</h1>
    <div class="status">الحالة: ${statusText}</div>

    <label for="botName">اسم البوت</label>
    <input id="botName" type="text" value="SupportBot" />

    <label for="botType">المزايا</label>
    <select id="botType">
      <option value="ticket" selected>Ticket System (تذاكر)</option>
      <option value="mod_welcome">Moderation + Welcome (إدارة + ترحيب)</option>
      <option value="moderation">Moderation Only (إدارة فقط)</option>
      <option value="welcome">Welcome Only (ترحيب فقط)</option>
    </select>

    <button id="generateBtn" type="button">توليد الكود</button>

    <h2>index.js</h2>
    <pre id="indexCode">${initialFiles.indexJs.replace(/</g, '&lt;')}</pre>

    <h2>package.json</h2>
    <pre id="pkgCode">${initialFiles.packageJson.replace(/</g, '&lt;')}</pre>
  </div>

  <script>
    const templates = {
      ticket: ${JSON.stringify(buildGeneratedFiles('__NAME__', 'ticket'))},
      mod_welcome: ${JSON.stringify(buildGeneratedFiles('__NAME__', 'mod_welcome'))},
      moderation: ${JSON.stringify(buildGeneratedFiles('__NAME__', 'moderation'))},
      welcome: ${JSON.stringify(buildGeneratedFiles('__NAME__', 'welcome'))}
    };

    function slugify(name) {
      const s = String(name || 'custom-bot').toLowerCase().replace(/[^a-z0-9-_]/g, '-').replace(/-+/g, '-').replace(/^-|-$/g, '');
      return s || 'custom-bot';
    }

    function escapeSingle(str) {
      return String(str || '').replace(/\\\\/g, '\\\\\\\\').replace(/'/g, "\\\\'");
    }

    function updateCodes() {
      const rawName = (document.getElementById('botName').value || 'CustomBot').trim() || 'CustomBot';
      const type = document.getElementById('botType').value;
      const tpl = templates[type] || templates.ticket;

      const idx = tpl.indexJs
        .replaceAll('__NAME__', escapeSingle(rawName))
        .replaceAll('CustomBot', escapeSingle(rawName));

      const pkg = tpl.packageJson
        .replaceAll('"custom-bot"', JSON.stringify(slugify(rawName)))
        .replaceAll('__NAME__', rawName);

      document.getElementById('indexCode').textContent = idx;
      document.getElementById('pkgCode').textContent = pkg;
    }

    document.getElementById('generateBtn').addEventListener('click', updateCodes);
  </script>
</body>
</html>`);
});

app.listen(PORT, '0.0.0.0', () => {
  console.log(`🌐 Dashboard listening on port ${PORT}`);
});

client.login(TOKEN);
