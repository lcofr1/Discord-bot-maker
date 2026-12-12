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
  intents: [
    GatewayIntentBits.Guilds,
    GatewayIntentBits.GuildMessages,
    GatewayIntentBits.GuildVoiceStates,
    GatewayIntentBits.GuildMembers,
    GatewayIntentBits.MessageContent,
  ],
});

const cfg = {
  channelId: '',
  roleId: '',
  title: 'Tickets',
  desc: 'Click the button to open a ticket.',
  welcome: 'Welcome {user}, write your issue here.',
  welcomeChannelId: '',
  welcomeMsg: 'أهلاً بك {user} في **{server}**! أنت العضو رقم **{count}**.',
};

const commands = [
  {
    name: 'move',
    description: 'سحب عضو إلى روم صوتي',
    default_member_permissions: String(PermissionFlagsBits.MoveMembers),
    options: [
      { name: 'user', description: 'العضو المراد سحبه', type: 6, required: true },
      {
        name: 'channel',
        description: 'الروم الصوتي',
        type: 7,
        channel_types: [ChannelType.GuildVoice],
        required: true,
      },
    ],
  },
  {
    name: 'timeout',
    description: 'إعطاء تايم أوت لعضو',
    default_member_permissions: String(PermissionFlagsBits.ModerateMembers),
    options: [
      { name: 'user', description: 'العضو', type: 6, required: true },
      { name: 'minutes', description: 'المدة بالدقائق (1 - 40320)', type: 4, min_value: 1, max_value: 40320, required: true },
      { name: 'reason', description: 'السبب', type: 3, required: false },
    ],
  },
  {
    name: 'untimeout',
    description: 'إلغاء التايم أوت عن عضو',
    default_member_permissions: String(PermissionFlagsBits.ModerateMembers),
    options: [
      { name: 'user', description: 'العضو', type: 6, required: true },
      { name: 'reason', description: 'السبب', type: 3, required: false },
    ],
  },
  {
    name: 'lock',
    description: 'قفل روم كتابي',
    default_member_permissions: String(PermissionFlagsBits.ManageChannels),
    options: [
      {
        name: 'channel',
        description: 'الروم الكتابي (اختياري)',
        type: 7,
        channel_types: [ChannelType.GuildText],
        required: false,
      },
      { name: 'role', description: 'رتبة محددة للقفل (اختياري)', type: 8, required: false },
    ],
  },
  {
    name: 'unlock',
    description: 'إلغاء قفل روم كتابي',
    default_member_permissions: String(PermissionFlagsBits.ManageChannels),
    options: [
      {
        name: 'channel',
        description: 'الروم الكتابي (اختياري)',
        type: 7,
        channel_types: [ChannelType.GuildText],
        required: false,
      },
      { name: 'role', description: 'رتبة محددة لإلغاء القفل (اختياري)', type: 8, required: false },
    ],
  },
  {
    name: 'ban',
    description: 'حظر عضو (باند)',
    default_member_permissions: String(PermissionFlagsBits.BanMembers),
    options: [
      { name: 'user', description: 'العضو', type: 6, required: true },
      { name: 'reason', description: 'السبب', type: 3, required: false },
    ],
  },
  {
    name: 'kick',
    description: 'طرد عضو',
    default_member_permissions: String(PermissionFlagsBits.KickMembers),
    options: [
      { name: 'user', description: 'العضو', type: 6, required: true },
      { name: 'reason', description: 'السبب', type: 3, required: false },
    ],
  },
  {
    name: 'clear',
    description: 'حذف عدد من الرسائل (1 - 100)',
    default_member_permissions: String(PermissionFlagsBits.ManageMessages),
    options: [
      { name: 'amount', description: 'عدد الرسائل (1 - 100)', type: 4, min_value: 1, max_value: 100, required: true },
    ],
  },
  {
    name: 'ticket',
    description: 'إرسال لوحة التذاكر',
    default_member_permissions: String(PermissionFlagsBits.ManageChannels),
    options: [
      {
        name: 'channel',
        description: 'الروم الكتابي',
        type: 7,
        channel_types: [ChannelType.GuildText],
        required: false,
      },
    ],
  },
  {
    name: 'rate',
    description: 'إرسال تقييم من 1 إلى 5',
    options: [
      { name: 'stars', description: 'التقييم من 1 إلى 5', type: 4, min_value: 1, max_value: 5, required: true },
      { name: 'comment', description: 'تعليقك', type: 3, required: false },
    ],
  },
  {
    name: 'send',
    description: 'إرسال رسالة إلى روم',
    default_member_permissions: String(PermissionFlagsBits.ManageMessages),
    options: [
      { name: 'message', description: 'نص الرسالة', type: 3, required: true },
      {
        name: 'channel',
        description: 'الروم المستهدف',
        type: 7,
        channel_types: [ChannelType.GuildText],
        required: false,
      },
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

client.on(Events.GuildMemberAdd, async (member) => {
  try {
    const guild = member.guild;
    const ch =
      (cfg.welcomeChannelId ? await guild.channels.fetch(cfg.welcomeChannelId).catch(() => null) : null) ||
      guild.systemChannel ||
      guild.channels.cache.find((c) => c.type === ChannelType.GuildText);

    if (!ch || !ch.isTextBased()) return;

    const text = cfg.welcomeMsg
      .replaceAll('{user}', member.toString())
      .replaceAll('{server}', guild.name)
      .replaceAll('{count}', String(guild.memberCount || ''));

    const emb = new EmbedBuilder()
      .setTitle('عضو جديد انضم للسيرفر')
      .setDescription(text)
      .setColor(0x3b82f6)
      .setThumbnail(member.user.displayAvatarURL());

    await ch.send({
      content: member.toString(),
      embeds: [emb],
      allowedMentions: { users: [member.id] },
    });
  } catch (err) {
    console.error('Welcome error:', err);
  }
});

// أوامر نصية عربية مباشرة بدون سلاش
client.on(Events.MessageCreate, async (msg) => {
  try {
    if (msg.author.bot || !msg.guild || !msg.member) return;
    const text = msg.content.trim();
    if (!text) return;

    const parts = text.split(/\s+/);
    const cmd = parts[0];

    // حذف [العدد] (مثال: حذف 7 أو حذف)
    if (cmd === 'حذف' || cmd === 'مسح') {
      if (!msg.member.permissions.has(PermissionFlagsBits.ManageMessages)) return;
      const amt = Math.min(Math.max(parseInt(parts[1], 10) || 5, 1), 100);
      await msg.delete().catch(() => {});
      const del = await msg.channel.bulkDelete(amt, true);
      return msg.channel.send(`تم حذف ${del.size} رسالة.`);
    }

    // قفل
    if (cmd === 'قفل') {
      if (!msg.member.permissions.has(PermissionFlagsBits.ManageChannels)) return;
      await msg.channel.permissionOverwrites.edit(msg.guild.roles.everyone, { SendMessages: false });
      return msg.reply(`تم قفل ${msg.channel.toString()}.`);
    }

    // فتح / الغاء القفل
    if (cmd === 'فتح' || text.startsWith('الغاء القفل') || text.startsWith('إلغاء القفل')) {
      if (!msg.member.permissions.has(PermissionFlagsBits.ManageChannels)) return;
      await msg.channel.permissionOverwrites.edit(msg.guild.roles.everyone, { SendMessages: null });
      return msg.reply(`تم إلغاء قفل ${msg.channel.toString()}.`);
    }

    // سحب @عضو (يسحبه إلى نفس الروم الصوتي الذي أنت فيه)
    if (cmd === 'سحب') {
      if (!msg.member.permissions.has(PermissionFlagsBits.MoveMembers)) return;
      const target = msg.mentions.members.first();
      if (!target || !target.voice?.channel) {
        return msg.reply('منشن عضو موجود في روم صوتي.');
      }
      const dest = msg.member.voice?.channel;
      if (!dest) return msg.reply('ادخل روم صوتي أولاً عشان أسحب العضو لعندك.');
      await target.voice.setChannel(dest);
      return msg.reply(`تم سحب ${target.user.tag} إلى ${dest.toString()}.`);
    }

    // تايم @عضو [الدقائق]
    if (cmd === 'تايم') {
      if (!msg.member.permissions.has(PermissionFlagsBits.ModerateMembers)) return;
      const target = msg.mentions.members.first();
      if (!target || !target.moderatable) return msg.reply('منشن عضو صالح لإعطائه تايم أوت.');
      const mins = Math.min(Math.max(parseInt(parts[2], 10) || 10, 1), 40320);
      await target.timeout(mins * 60 * 1000, 'أمر تايم');
      return msg.reply(`تم إعطاء ${target.user.tag} تايم أوت لمدة ${mins} دقيقة.`);
    }

    // فك التايم @عضو / الغاء التايم @عضو
    if (text.startsWith('فك التايم') || text.startsWith('الغاء التايم') || text.startsWith('إلغاء التايم')) {
      if (!msg.member.permissions.has(PermissionFlagsBits.ModerateMembers)) return;
      const target = msg.mentions.members.first();
      if (!target || !target.moderatable) return msg.reply('منشن العضو لفك التايم أوت عنه.');
      await target.timeout(null, 'إلغاء التايم أوت');
      return msg.reply(`تم إلغاء التايم أوت عن ${target.user.tag}.`);
    }

    // طرد @عضو
    if (cmd === 'طرد') {
      if (!msg.member.permissions.has(PermissionFlagsBits.KickMembers)) return;
      const target = msg.mentions.members.first();
      if (!target || !target.kickable) return msg.reply('منشن عضو صالح للطرد.');
      await target.kick('أمر طرد');
      return msg.reply(`تم طرد ${target.user.tag}.`);
    }

    // باند @عضو
    if (cmd === 'باند') {
      if (!msg.member.permissions.has(PermissionFlagsBits.BanMembers)) return;
      const target = msg.mentions.members.first();
      if (!target || !target.bannable) return msg.reply('منشن عضو صالح للحظر.');
      await target.ban({ reason: 'أمر باند' });
      return msg.reply(`تم حظر ${target.user.tag}.`);
    }
  } catch (err) {
    console.error('Message command error:', err);
  }
});

client.on(Events.InteractionCreate, async (i) => {
  try {
    if (!i.guild) return;

    if (i.isChatInputCommand()) {
      if (i.commandName === 'move') {
        const u = i.options.getUser('user', true);
        const voiceCh = i.options.getChannel('channel', true);
        const m = await i.guild.members.fetch(u.id).catch(() => null);
        if (!m || !m.voice?.channel) {
          return i.reply({ content: 'العضو غير موجود في أي روم صوتي.' });
        }
        await m.voice.setChannel(voiceCh);
        return i.reply({ content: `تم سحب ${u.tag} إلى ${voiceCh.toString()}.` });
      }

      if (i.commandName === 'timeout') {
        const u = i.options.getUser('user', true);
        const m = await i.guild.members.fetch(u.id).catch(() => null);
        const mins = i.options.getInteger('minutes', true);
        const reason = i.options.getString('reason') || 'بدون سبب';
        if (!m || !m.moderatable) {
          return i.reply({ content: 'لا يمكن إعطاء هذا العضو تايم أوت.' });
        }
        await m.timeout(mins * 60 * 1000, reason);
        return i.reply({ content: `تم إعطاء ${u.tag} تايم أوت لمدة ${mins} دقيقة (${reason}).` });
      }

      if (i.commandName === 'untimeout') {
        const u = i.options.getUser('user', true);
        const m = await i.guild.members.fetch(u.id).catch(() => null);
        const reason = i.options.getString('reason') || 'إلغاء التايم أوت';
        if (!m || !m.moderatable) {
          return i.reply({ content: 'لا يمكن فك التايم أوت عن هذا العضو.' });
        }
        await m.timeout(null, reason);
        return i.reply({ content: `تم إلغاء التايم أوت عن ${u.tag}.` });
      }

      if (i.commandName === 'lock' || i.commandName === 'unlock') {
        const ch = i.options.getChannel('channel') || i.channel;
        const targetRole = i.options.getRole('role') || i.guild.roles.everyone;
        if (!ch || ch.type !== ChannelType.GuildText || !ch.permissionOverwrites) {
          return i.reply({ content: 'الروم غير صالح للقفل أو الفتح.' });
        }
        const isLock = i.commandName === 'lock';
        await ch.permissionOverwrites.edit(targetRole, {
          SendMessages: isLock ? false : null,
        });
        return i.reply({
          content: isLock
            ? `تم قفل ${ch.toString()} على ${targetRole.toString()}.`
            : `تم إلغاء قفل ${ch.toString()} عن ${targetRole.toString()}.`,
        });
      }

      if (i.commandName === 'ban') {
        const u = i.options.getUser('user', true);
        const m = await i.guild.members.fetch(u.id).catch(() => null);
        const reason = i.options.getString('reason') || 'بدون سبب';
        if (!m || !m.bannable) {
          return i.reply({ content: 'لا يمكن حظر هذا العضو.' });
        }
        await m.ban({ reason });
        return i.reply({ content: `تم حظر ${u.tag} (${reason}).` });
      }

      if (i.commandName === 'kick') {
        const u = i.options.getUser('user', true);
        const m = await i.guild.members.fetch(u.id).catch(() => null);
        const reason = i.options.getString('reason') || 'بدون سبب';
        if (!m || !m.kickable) {
          return i.reply({ content: 'لا يمكن طرد هذا العضو.' });
        }
        await m.kick(reason);
        return i.reply({ content: `تم طرد ${u.tag} (${reason}).` });
      }

      if (i.commandName === 'clear') {
        const amt = i.options.getInteger('amount', true);
        if (!i.channel || !i.channel.bulkDelete) {
          return i.reply({ content: 'لا يمكن حذف الرسائل هنا.' });
        }
        const del = await i.channel.bulkDelete(amt, true);
        return i.reply({ content: `تم حذف ${del.size} رسالة.` });
      }

      if (i.commandName === 'ticket') {
        const ch =
          i.options.getChannel('channel') ||
          (cfg.channelId ? await i.guild.channels.fetch(cfg.channelId).catch(() => null) : null) ||
          i.channel;
        if (!ch || !ch.isTextBased()) return i.reply({ content: 'Invalid channel.' });

        const emb = new EmbedBuilder().setTitle(cfg.title).setDescription(cfg.desc).setColor(0x5865f2);
        const row = new ActionRowBuilder().addComponents(
          new ButtonBuilder().setCustomId('open_ticket').setLabel('Open Ticket').setStyle(ButtonStyle.Primary)
        );
        await ch.send({ embeds: [emb], components: [row] });
        return i.reply({ content: `تم إرسال لوحة التذاكر في ${ch.toString()}.` });
      }
    }

    if (i.isButton()) {
      if (i.customId === 'open_ticket') {
        const old = i.guild.channels.cache.find((c) => c.name === `ticket-${i.user.id}`);
        if (old) return i.reply({ content: `لديك تذكرة مفتوحة بالفعل: ${old.toString()}` });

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

        return i.reply({ content: `تم فتح التذكرة: ${tch.toString()}` });
      }

      if (i.customId === 'close_ticket') {
        await i.reply({ content: 'جاري إغلاق التذكرة...' });
        setTimeout(() => i.channel.delete().catch(() => {}), 1500);
      }
    }
  } catch (err) {
    console.error('Interaction error:', err);
    const payload = { content: 'حدث خطأ أثناء تنفيذ الأمر.' };
    if (i.replied || i.deferred) return i.followUp(payload).catch(() => {});
    return i.reply(payload).catch(() => {});
  }
});

const ratings = [];
const modLogs = [];

registerRateAndSend(client);
registerDashboard(client, { cfg, ratings, modLogs });

client.login(TOKEN);
        
