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
  AttachmentBuilder,
  ActionRowBuilder,
  ButtonBuilder,
  ButtonStyle,
  ChannelType
} = require('discord.js');

const TOKEN = process.env.DISCORD_TOKEN || 'PUT_YOUR_BOT_TOKEN_HERE';
const WELCOME_CHANNEL_ID = process.env.WELCOME_CHANNEL_ID || '';

const client = new Client({
  intents: [
    GatewayIntentBits.Guilds,
    GatewayIntentBits.GuildMembers
  ]
});

function generateBotPackage(botName, mode) {
  const cleanName = (botName || 'DiscordBot').trim() || 'DiscordBot';
  const safeTitle = cleanName.replace(/[`'"]/g, '');

  const modEnabled = mode === 'both' || mode === 'mod';
  const welcomeEnabled = mode === 'both' || mode === 'welcome';
  const ticketEnabled = mode === 'ticket';

  const intents = ['GatewayIntentBits.Guilds'];
  if (welcomeEnabled) intents.push('GatewayIntentBits.GuildMembers');

  const extraImports = ticketEnabled
    ? ', ActionRowBuilder, ButtonBuilder, ButtonStyle, ChannelType'
    : '';

  const cmdList = [];
  const codeLines = [];

  if (modEnabled) {
    cmdList.push(
      "new SlashCommandBuilder().setName('clear').setDescription('Clear messages').addIntegerOption((o)=>o.setName('amount').setDescription('1-100').setMinValue(1).setMaxValue(100).setRequired(true)).setDefaultMemberPermissions(PermissionFlagsBits.ManageMessages)",
      "new SlashCommandBuilder().setName('lock').setDescription('Lock channel').setDefaultMemberPermissions(PermissionFlagsBits.ManageChannels)",
      "new SlashCommandBuilder().setName('unlock').setDescription('Unlock channel').setDefaultMemberPermissions(PermissionFlagsBits.ManageChannels)",
      "new SlashCommandBuilder().setName('timeout').setDescription('Timeout member').addUserOption((o)=>o.setName('user').setDescription('Member').setRequired(true)).addIntegerOption((o)=>o.setName('minutes').setDescription('1-40320').setMinValue(1).setMaxValue(40320).setRequired(true)).addStringOption((o)=>o.setName('reason').setDescription('Reason')).setDefaultMemberPermissions(PermissionFlagsBits.ModerateMembers)",
      "new SlashCommandBuilder().setName('kick').setDescription('Kick member').addUserOption((o)=>o.setName('user').setDescription('Member').setRequired(true)).addStringOption((o)=>o.setName('reason').setDescription('Reason')).setDefaultMemberPermissions(PermissionFlagsBits.KickMembers)",
      "new SlashCommandBuilder().setName('ban').setDescription('Ban member').addUserOption((o)=>o.setName('user').setDescription('Member').setRequired(true)).addStringOption((o)=>o.setName('reason').setDescription('Reason')).setDefaultMemberPermissions(PermissionFlagsBits.BanMembers)"
    );

    codeLines.push(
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
    );
  }

  if (ticketEnabled) {
    cmdList.push(
      "new SlashCommandBuilder().setName('ticket-panel').setDescription('Send ticket panel').setDefaultMemberPermissions(PermissionFlagsBits.Administrator)"
    );

    codeLines.push(
      "    if (interaction.commandName === 'ticket-panel') {",
      "      const emb = new EmbedBuilder().setColor(0x5865f2).setTitle('Support Tickets').setDescription('Click the button to open a ticket.');",
      "      const row = new ActionRowBuilder().addComponents(new ButtonBuilder().setCustomId('open_ticket').setLabel('Open Ticket').setStyle(ButtonStyle.Primary));",
      "      return interaction.reply({ embeds: [emb], components: [row] });",
      "    }"
    );
  }

  const buttonCode = ticketEnabled
    ? [
        "  if (interaction.isButton() && interaction.customId === 'open_ticket') {",
        "    if (!interaction.guild) return;",
        "    const exists = interaction.guild.channels.cache.find((c) => c.name === 'ticket-' + interaction.user.id);",
        "    if (exists) return interaction.reply({ content: 'Ticket already open: ' + exists.toString(), ephemeral: true });",
        "    const ch = await interaction.guild.channels.create({",
        "      name: 'ticket-' + interaction.user.id,",
        "      type: ChannelType.GuildText,",
        "      permissionOverwrites: [",
        "        { id: interaction.guild.roles.everyone.id, deny: [PermissionFlagsBits.ViewChannel] },",
        "        { id: interaction.user.id, allow: [PermissionFlagsBits.ViewChannel, PermissionFlagsBits.SendMessages, PermissionFlagsBits.ReadMessageHistory] },",
        "        { id: client.user.id, allow: [PermissionFlagsBits.ViewChannel, PermissionFlagsBits.SendMessages, PermissionFlagsBits.ManageChannels] }",
        "      ]",
        "    });",
        "    const closeRow = new ActionRowBuilder().addComponents(new ButtonBuilder().setCustomId('close_ticket').setLabel('Close Ticket').setStyle(ButtonStyle.Danger));",
        "    await ch.send({ content: 'Welcome ' + interaction.user.toString(), components: [closeRow] });",
        "    return interaction.reply({ content: 'Created ' + ch.toString(), ephemeral: true });",
        "  }",
        "  if (interaction.isButton() && interaction.customId === 'close_ticket') {",
        "    if (!interaction.channel) return;",
        "    await interaction.reply('Closing ticket...');",
        "    setTimeout(() => { interaction.channel.delete().catch(() => {}); }, 1500);",
        "  }"
      ].join('\n')
    
