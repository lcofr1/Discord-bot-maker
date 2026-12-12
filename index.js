require('dotenv').config();
const express = require('express');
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

const app = express();
const PORT = process.env.PORT || 3000;
const TOKEN = process.env.DISCORD_TOKEN;

if (!TOKEN) {
  console.error('DISCORD_TOKEN missing');
  process.exit(1);
}

app.use(express.json());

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

const esc = (s) =>
  String(s || '')
    .replace(/&/g, '&amp;')
    .replace(/</g, '&lt;')
    .replace(/>/g, '&gt;')
    .replace(/"/g, '&quot;');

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

app.post('/api/settings', (req, res) => {
  const b = req.body || {};
  if (typeof b.channelId === 'string') cfg.channelId = b.channelId;
  if (typeof b.roleId === 'string') cfg.roleId = b.roleId;
  if (typeof b.title === 'string' && b.title.trim()) cfg.title = b.title.trim();
  if (typeof b.desc === 'string' && b.desc.trim()) cfg.desc = b.desc.trim();
  if (typeof b.welcome === 'string' && b.welcome.trim()) cfg.welcome = b.welcome.trim();
  res.json({ ok: true });
});

app.get('/', (req, res) => {
  const status = client.user ? `Online (${esc(client.user.tag)})` : 'Starting...';
  const chList = [];
  const roleList = [];
  for (const g of client.guilds.cache.values()) {
    for (const c of g.channels.cache.values()) {
      if (c.type === ChannelType.GuildText) chList.push({ id: c.id, name: c.name });
    }
    for (const r of g.roles.cache.values()) {
      if (!r.managed && r.id !== g.id) roleList.push({ id: r.id, name: r.name });
    }
  }
  const chOpts =
    '<option value="">Current channel</option>' +
    chList.map((c) => `<option value="${esc(c.id)}" ${c.id === cfg.channelId ? 'selected' : ''}>#${esc(c.name)}</option>`).join('');
  const roleOpts =
    '<option value="">No role mention</option>' +
    roleList.map((r) => `<option value="${esc(r.id)}" ${r.id === cfg.roleId ? 'selected' : ''}>@${esc(r.name)}</option>`).join('');

  res.type('html').send(
    `<!DOCTYPE html><html><head><meta charset="UTF-8"/><meta name="viewport" content="width=device-width,initial-scale=1.0"/><title>Dashboard</title><style>body{margin:0;font-family:sans-serif;background:#0f172a;color:#f8fafc;padding:16px}.box{max-width:640px;margin:auto;background:#1e293b;padding:18px;border-radius:12px}label{display:block;margin-top:10px;font-size:14px;color:#cbd5e1}input,select,textarea{width:100%;padding:9px;margin-top:5px;border-radius:8px;border:1px solid #334155;background:#0f172a;color:#fff}button{margin-top:14px;padding:10px 18px;border:0;border-radius:8px;background:#3b82f6;color:#fff;font-weight:bold;cursor:pointer}</style></head><body><div class="box"><h3>Tickets & Mod — ${status}</h3><label>Panel Channel</label><select id="ch">${chOpts}</select><label>Staff Mention Role</label><select id="rl">${roleOpts}</select><label>Panel Title</label><input id="ti" value="${esc(cfg.title)}"/><label>Panel Description</label><textarea id="ds">${esc(cfg.desc)}</textarea><label>Welcome Message ({user})</label><input id="wl" value="${esc(cfg.welcome)}"/><button type="button" onclick="save()">Save</button><span id="ok" style="margin-right:10px;color:#4ade80"></span></div><script>async function save(){const r=await fetch('/api/settings',{method:'POST',headers:{'Content-Type':'application/json'},body:JSON.stringify({channelId:ch.value,roleId:rl.value,title:ti.value,desc:ds.value,welcome:wl.value})});if(r.ok){ok.textContent='Saved';setTimeout(()=>ok.textContent='',2000);}}</script></body></html>`
  );
});

app.listen(PORT, '0.0.0.0', () => console.log(`Listening on ${PORT}`));
client.login(TOKEN);
