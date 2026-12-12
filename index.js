require('dotenv').config();
const {
  Client,
  GatewayIntentBits,
  Events,
  REST,
  Routes,
  SlashCommandBuilder,
  PermissionFlagsBits,
  EmbedBuilder,
  AttachmentBuilder
} = require('discord.js');

const TOKEN = process.env.DISCORD_TOKEN || 'PUT_YOUR_BOT_TOKEN_HERE';
const WELCOME_CHANNEL_ID = process.env.WELCOME_CHANNEL_ID || '';

const client = new Client({
  intents: [
    GatewayIntentBits.Guilds,
    GatewayIntentBits.GuildMembers
  ]
});

function generateBotPackage(botName, modEnabled, welcomeEnabled) {
  const cleanName = (botName || 'DiscordBot').trim() || 'DiscordBot';
  const safeTitle = cleanName.replace(/[`'"]/g, '');
  const intents = ['GatewayIntentBits.Guilds'];
  if (welcomeEnabled) intents.push('GatewayIntentBits.GuildMembers');

  const modCmds = modEnabled
    ? [
        "new SlashCommandBuilder().setName('clear').setDescription('Clear messages').addIntegerOption((o)=>o.setName('amount').setDescription('1-100').setMinValue(1).setMaxValue(100).setRequired(true)).setDefaultMemberPermissions(PermissionFlagsBits.ManageMessages)",
        "new SlashCommandBuilder().setName('lock').setDescription('Lock channel').setDefaultMemberPermissions(PermissionFlagsBits.ManageChannels)",
        "new SlashCommandBuilder().setName('unlock').setDescription('Unlock channel').setDefaultMemberPermissions(PermissionFlagsBits.ManageChannels)",
        "new SlashCommandBuilder().setName('timeout').setDescription('Timeout member').addUserOption((o)=>o.setName('user').setDescription('Member').setRequired(true)).addIntegerOption((o)=>o.setName('minutes').setDescription('1-40320').setMinValue(1).setMaxValue(40320).setRequired(true)).addStringOption((o)=>o.setName('reason').setDescription('Reason')).setDefaultMemberPermissions(PermissionFlagsBits.ModerateMembers)",
        "new SlashCommandBuilder().setName('kick').setDescription('Kick member').addUserOption((o)=>o.setName('user').setDescription('Member').setRequired(true)).addStringOption((o)=>o.setName('reason').setDescription('Reason')).setDefaultMemberPermissions(PermissionFlagsBits.KickMembers)",
        "new SlashCommandBuilder().setName('ban').setDescription('Ban member').addUserOption((o)=>o.setName('user').setDescription('Member').setRequired(true)).addStringOption((o)=>o.setName('reason').setDescription('Reason')).setDefaultMemberPermissions(PermissionFlagsBits.BanMembers)"
      ].join(',\n    ')
    : '';

  const modCode = modEnabled
    ? [
        "    if (interaction.commandName === 'clear') {",
        "      const amt = interaction.options.getInteger('amount', true);",
        "      if (!interaction.channel || !('bulkDelete' in interaction.channel)) return interaction.reply({ content: 'Cannot clear here.', ephemeral: true });",
        "      const del = await interaction.channel.bulkDelete(amt, true);",
        "      return interaction.reply({ content: 'Cleared ' + del.size + ' messages.', ephemeral: true });",
        "    }",
        "    if (interaction.commandName === 'lock') {",
        "      if (!interaction.guild || !interaction.channel || !('permissionOverwrites' in interaction.channel)) return interaction.reply({ content: 'Cannot lock here.', ephemeral: true });",
        "      await interaction.channel.permissionOverwrites.edit(interaction.guild.roles.everyone, { SendMessages: false });",
        "      return interaction.reply('Channel locked.');",
        "    }",
        "    if (interaction.commandName === 'unlock') {",
        "      if (!interaction.guild || !interaction.channel || !('permissionOverwrites' in interaction.channel)) return interaction.reply({ content: 'Cannot unlock here.', ephemeral: true });",
        "      await interaction.channel.permissionOverwrites.edit(interaction.guild.roles.everyone, { SendMessages: null });",
        "      return interaction.reply('Channel unlocked.');",
        "    }",
        "    if (interaction.commandName === 'timeout') {",
        "      if (!interaction.guild) return;",
        "      const u = interaction.options.getUser('user', true);",
        "      const m = interaction.options.getInteger('minutes', true);",
        "      const r = interaction.options.getString('reason') || 'No reason';",
        "      const mem = await interaction.guild.members.fetch(u.id).catch(() => null);",
        "      if (!mem || !mem.moderatable) return interaction.reply({ content: 'Cannot timeout member.', ephemeral: true });",
        "      await mem.timeout(m * 60 * 1000, r);",
        "      return interaction.reply('Timed out ' + u.tag + ' for ' + m + 'm. Reason: ' + r);",
        "    }",
        "    if (interaction.commandName === 'kick') {",
        "      if (!interaction.guild) return;",
        "      const u = interaction.options.getUser('user', true);",
        "      const r = interaction.options.getString('reason') || 'No reason';",
        "      const mem = await interaction.guild.members.fetch(u.id).catch(() => null);",
        "      if (!mem || !mem.kickable) return interaction.reply({ content: 'Cannot kick member.', ephemeral: true });",
        "      await mem.kick(r);",
        "      return interaction.reply('Kicked ' + u.tag + '. Reason: ' + r);",
        "    }",
        "    if (interaction.commandName === 'ban') {",
        "      if (!interaction.guild) return;",
        "      const u = interaction.options.getUser('user', true);",
        "      const r = interaction.options.getString('reason') || 'No reason';",
        "      const mem = await interaction.guild.members.fetch(u.id).catch(() => null);",
        "      if (mem && !mem.bannable) return interaction.reply({ content: 'Cannot ban member.', ephemeral: true });",
        "      await interaction.guild.members.ban(u.id, { reason: r });",
        "      return interaction.reply('Banned ' + u.tag + '. Reason: ' + r);",
        "    }"
      ].join('\n')
    : '';

  const welcomeCode = welcomeEnabled
    ? [
        "client.on(Events.GuildMemberAdd, async (member) => {",
        "  if (!WELCOME_CHANNEL_ID) return;",
        "  const ch = member.guild.channels.cache.get(WELCOME_CHANNEL_ID);",
        "  if (!ch || !ch.isTextBased()) return;",
        "  const emb = new EmbedBuilder().setColor(0x5865f2).setTitle('Welcome to " + safeTitle + "').setDescription('Welcome ' + member.user.username + '!').setThumbnail(member.user.displayAvatarURL());",
        "  await ch.send({ embeds: [emb] });",
        "});"
      ].join('\n')
    : '';

  const indexJs = [
    "require('dotenv').config();",
    "const { Client, GatewayIntentBits, Events, REST, Routes, SlashCommandBuilder, PermissionFlagsBits, EmbedBuilder } = require('discord.js');",
    "const TOKEN = process.env.DISCORD_TOKEN || '';",
    "const WELCOME_CHANNEL_ID = process.env.WELCOME_CHANNEL_ID || '';",
    "const client = new Client({ intents: [" + intents.join(', ') + "] });",
    "const commands = [" + modCmds + "].map((c) => c.toJSON());",
    "client.once(Events.ClientReady, async (c) => {",
    "  console.log('Bot online:', c.user.tag);",
    "  const rest = new REST({ version: '10' }).setToken(TOKEN);",
    "  await rest.put(Routes.applicationCommands(c.user.id), { body: commands });",
    "  console.log('Commands registered.');",
    "});",
    "client.on(Events.InteractionCreate, async (interaction) => {",
    "  if (!interaction.isChatInputCommand()) return;",
    "  try {",
    modCode,
    "  } catch (e) {",
    "    console.error(e);",
    "    if (!interaction.replied) await interaction.reply({ content: 'Error running command.', ephemeral: true }).catch(() => {});",
    "  }",
    "});",
    welcomeCode,
    "client.login(TOKEN);"
  ].join('\n');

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
        { name: 'Welcome Only', value: 'welcome' }
      )
    )
].map((c) => c.toJSON());

client.once(Events.ClientReady, async (readyClient) => {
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
      const modEnabled = features === 'both' || features === 'mod';
      const welcomeEnabled = features === 'both' || features === 'welcome';
      const { indexJs, packageJson, envExample } = generateBotPackage(name, modEnabled, welcomeEnabled);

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

client.login(TOKEN);
