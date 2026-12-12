require('dotenv').config();
const {
  Client,
  GatewayIntentBits,
  Events,
  REST,
  Routes,
  EmbedBuilder,
  ActionRowBuilder,
  ButtonBuilder,
  ButtonStyle,
  ChannelType,
  PermissionFlagsBits,
} = require('discord.js');
const { registerRateAndSend } = require('./rateAndSend');
const { registerDashboard } = require('./dashboard');

const TOKEN = process.env.DISCORD_TOKEN;

if (!TOKEN) {
  console.error('DISCORD_TOKEN missing');
  process.exit(1);
}

const client = new Client({
  intents: [GatewayIntentBits.Guilds, GatewayIntentBits.GuildMessages],
});

const cfg = {
  channelId: '',
  roleId: '',
  title: 'Tickets',
  desc: 'Click the button to open a ticket.',
  welcome: 'Welcome {user}, write your issue here.',
};

const commands = [
  {
    name: 'ban',
    description: 'Ban member',
    default_member_permissions: String(PermissionFlagsBits.BanMembers),
    options: [
      { name: 'user', description: 'User', type: 6, required: true },
      { name: 'reason', description: 'Reason', type: 3, required: false },
    ],
  },
  {
    name: 'kick',
    description: 'Kick member',
    default_member_permissions: String(PermissionFlagsBits.KickMembers),
    options: [
      { name: 'user', description: 'User', type: 6, required: true },
      { name: 'reason', description: 'Reason', type: 3, required: false },
    ],
  },
  {
    name: 'timeout',
    description: 'Timeout member',
    default_member_permissions: String(PermissionFlagsBits.ModerateMembers),
    options: [
      { name: 'user', description: 'User', type: 6, required: true },
      { name: 'minutes', description: 'Minutes', type: 4, min_value: 1, max_value: 40320, required: true },
      { name: 'reason', description: 'Reason', type: 3, required: false },
    ],
  },
  {
    name: 'clear',
    description: 'Clear messages',
    default_member_permissions: String(PermissionFlagsBits.ManageMessages),
    options: [
      { name: 'amount', description: 'Amount 1-100', type: 4, min_value: 1, max_value: 100, required: true },
    ],
  },
  {
    name: 'ticket',
    description: 'Send ticket panel',
    default_member_permissions: String(PermissionFlagsBits.ManageChannels),
    options: [
      { name: 'channel', description: 'Text channel', type: 7, channel_types: [ChannelType.GuildText], required: false },
    ],
  },
  {
    name: 'rate',
    description: 'Submit a rating from 1 to 5',
    options: [
      { name: 'stars', description: 'Rating 1-5', type: 4, min_value: 1, max_value: 5, required: true },
      { name: 'comment', description: 'Your feedback or comment', type: 3, required: false },
    ],
  },
  {
    name: 'send',
    description: 'Send a message to a channel',
    default_member_permissions: String(PermissionFlagsBits.ManageMessages),
    options: [
      { name: 'message', description: 'Message text to send', type: 3, required: true },
      { name: 'channel', description: 'Target text channel', type: 7, channel_types: [ChannelType.GuildText], required: false },
    ],
  },
];

client.once(Events.ClientReady, async (c) => {
  console.log(`Online: ${c.user.tag}`);
  try {
    const rest = new REST({ version: '10' }).setToken(TOKEN);
    await rest.put(Routes.applicationCommands(c.user.id), { body: commands });
    console.log('Commands registered');
  } catch (err) {
    console.error('Register error:', err);
  }
});

client.on(Events.InteractionCreate, async (i) => {
  try {
    if (!i.guild) return;

    if (i.isChatInputCommand()) {
      if (i.commandName === 'ban') {
        const u = i.options.getUser('user', true);
        const m = await i.guild.members.fetch(u.id).catch(() => null);
        const reason = i.options.getString('reason') || 'No reason';
        if (!m || !m.bannable) return i.reply({ content: 'Cannot ban member.', ephemeral: true });
        await m.ban({ reason });
        return i.reply({ content: `Banned ${u.tag} (${reason})` });
      }

      if (i.commandName === 'kick') {
        const u = i.options.getUser('user', true);
        const m = await i.guild.members.fetch(u.id).catch(() => null);
        const reason = i.options.getString('reason') || 'No reason';
        if (!m || !m.kickable) return i.reply({ content: 'Cannot kick member.', ephemeral: true });
        await m.kick(reason);
        return i.reply({ content: `Kicked ${u.tag} (${reason})` });
      }

      if (i.commandName === 'timeout') {
        const u = i.options.getUser('user', true);
        const m = await i.guild.members.fetch(u.id).catch(() => null);
        const mins = i.options.getInteger('minutes', true);
        const reason = i.options.getString('reason') || 'No reason';
        if (!m || !m.moderatable) return i.reply({ content: 'Cannot timeout member.', ephemeral: true });
        await m.timeout(mins * 60 * 1000, reason);
        return i.reply({ content: `Timed out ${u.tag} for ${mins}m (${reason})` });
      }

      if (i.commandName === 'clear') {
        const amt = i.options.getInteger('amount', true);
        if (!i.channel || !i.channel.bulkDelete) return i.reply({ content: 'Cannot clear here.', ephemeral: true });
        const del = await i.channel.bulkDelete(amt, true);
        return i.reply({ content: `Deleted ${del.size} messages.`, ephemeral: true });
      }

      if (i.commandName === 'ticket') {
        const ch =
          i.options.getChannel('channel') ||
          (cfg.channelId ? await i.guild.channels.fetch(cfg.channelId).catch(() => null) : null) ||
          i.channel;
        if (!ch || !ch.isTextBased()) return i.reply({ content: 'Invalid channel.', ephemeral: true });

        const emb = new EmbedBuilder().setTitle(cfg.title).setDescription(cfg.desc).setColor(0x5865f2);
        const row = new ActionRowBuilder().addComponents(
          new ButtonBuilder().setCustomId('open_ticket').setLabel('Open Ticket').setStyle(ButtonStyle.Primary)
        );
        await ch.send({ embeds: [emb], components: [row] });
        return i.reply({ content: `Panel sent in ${ch.toString()}`, ephemeral: true });
      }
    }

    if (i.isButton()) {
      if (i.customId === 'open_ticket') {
        const old = i.guild.channels.cache.find((c) => c.name === `ticket-${i.user.id}`);
        if (old) return i.reply({ content: `Ticket already open: ${old.toString()}`, ephemeral: true });

        const overwrites = [
          { id: i.guild.roles.everyone.id, deny: [PermissionFlagsBits.ViewChannel] },
          {
            id: i.user.id,
            allow: [PermissionFlagsBits.ViewChannel, PermissionFlagsBits.SendMessages, PermissionFlagsBits.ReadMessageHistory],
          },
          {
            id: client.user.id,
            allow: [PermissionFlagsBits.ViewChannel, PermissionFlagsBits.SendMessages, PermissionFlagsBits.ManageChannels],
          },
        ];

        if (cfg.roleId) {
          overwrites.push({
            id: cfg.roleId,
            allow: [PermissionFlagsBits.ViewChannel, PermissionFlagsBits.SendMessages, PermissionFlagsBits.ReadMessageHistory],
          });
        }

        const tch = await i.guild.channels.create({
          name: `ticket-${i.user.id}`,
          type: ChannelType.GuildText,
          permissionOverwrites: overwrites,
        });

        const welcome = cfg.welcome.replaceAll('{user}', i.user.toString());
        const mention = [i.user.toString(), cfg.roleId ? `<@&${cfg.roleId}>` : ''].filter(Boolean).join(' ');
        const emb = new EmbedBuilder().setTitle('New Ticket').setDescription(welcome).setColor(0x22c55e);
        const row = new ActionRowBuilder().addComponents(
          new ButtonBuilder().setCustomId('close_ticket').setLabel('Close Ticket').setStyle(ButtonStyle.Danger)
        );

        await tch.send({
          content: mention,
          embeds: [emb],
          components: [row],
          allowedMentions: { users: [i.user.id], roles: cfg.roleId ? [cfg.roleId] : [] },
        });

        return i.reply({ content: `Ticket opened: ${tch.toString()}`, ephemeral: true });
      }

      if (i.customId === 'close_ticket') {
        await i.reply({ content: 'Closing ticket...', ephemeral: true });
        setTimeout(() => i.channel.delete().catch(() => {}), 1500);
      }
    }
  } catch (err) {
    console.error('Interaction error:', err);
    const payload = { content: 'Error occurred.', ephemeral: true };
    if (i.replied || i.deferred) return i.followUp(payload).catch(() => {});
    return i.reply(payload).catch(() => {});
  }
});

registerRateAndSend(client);
registerDashboard(client, { cfg });

client.login(TOKEN);
