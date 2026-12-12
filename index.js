const {
  Client,
  GatewayIntentBits,
  Partials,
  Collection,
  REST,
  Routes,
  SlashCommandBuilder,
  PermissionFlagsBits,
  ChannelType,
  EmbedBuilder,
  ActionRowBuilder,
  ButtonBuilder,
  ButtonStyle,
} = require('discord.js');
const { registerDashboard } = require('./dashboard');

const TOKEN = process.env.DISCORD_TOKEN || process.env.TOKEN;

if (!TOKEN) {
  console.error('Missing DISCORD_TOKEN environment variable.');
  process.exit(1);
}

const client = new Client({
  intents: [
    GatewayIntentBits.Guilds,
    GatewayIntentBits.GuildMembers,
    GatewayIntentBits.GuildMessages,
    GatewayIntentBits.MessageContent,
    GatewayIntentBits.GuildVoiceStates,
  ],
  partials: [Partials.Channel, Partials.Message, Partials.User, Partials.GuildMember],
});

client.commands = new Collection();

const state = {
  cfg: {
    channelId: '',
    roleId: '',
    title: 'التذاكر',
    desc: 'اضغط على الزر لفتح تذكرة جديدة.',
    welcome: 'مرحباً بك {user} في تذكرتك، سيقوم فريق الإدارة بالرد عليك قريباً.',
    welcomeChannelId: '',
    welcomeMsg: 'أهلاً بك {user} في {server}! أنت العضو رقم {count}.',
  },
  ratings: [],
  modLogs: [],
};

function logAction(text) {
  const t = new Date().toLocaleTimeString('en-GB', { hour: '2-digit', minute: '2-digit' });
  state.modLogs.unshift('[' + t + '] ' + text);
  if (state.modLogs.length > 30) state.modLogs.pop();
}

const commands = [
  new SlashCommandBuilder()
    .setName('ticket-panel')
    .setDescription('إرسال لوحة التذاكر في الروم')
    .setDefaultMemberPermissions(PermissionFlagsBits.ManageChannels),

  new SlashCommandBuilder()
    .setName('rate')
    .setDescription('إضافة تقييم للسيرفر أو الخدمة')
    .addIntegerOption((opt) =>
      opt.setName('stars').setDescription('عدد النجوم من 1 إلى 5').setRequired(true).setMinValue(1).setMaxValue(5)
    )
    .addStringOption((opt) =>
      opt.setName('comment').setDescription('تعليقك أو ملاحظتك').setRequired(false)
    ),

  new SlashCommandBuilder()
    .setName('lock')
    .setDescription('قفل الروم الحالي')
    .setDefaultMemberPermissions(PermissionFlagsBits.ManageChannels),

  new SlashCommandBuilder()
    .setName('unlock')
    .setDescription('إلغاء قفل الروم الحالي')
    .setDefaultMemberPermissions(PermissionFlagsBits.ManageChannels),

  new SlashCommandBuilder()
    .setName('clear')
    .setDescription('حذف عدد من الرسائل في الروم الحالي')
    .setDefaultMemberPermissions(PermissionFlagsBits.ManageMessages)
    .addIntegerOption((opt) =>
      opt.setName('amount').setDescription('عدد الرسائل (1 - 100)').setRequired(true).setMinValue(1).setMaxValue(100)
    ),

  new SlashCommandBuilder()
    .setName('timeout')
    .setDescription('إعطاء تايم أوت لعضو')
    .setDefaultMemberPermissions(PermissionFlagsBits.ModerateMembers)
    .addUserOption((opt) => opt.setName('user').setDescription('العضو').setRequired(true))
    .addIntegerOption((opt) =>
      opt.setName('minutes').setDescription('المدة بالدقائق (1 - 40320)').setRequired(true).setMinValue(1).setMaxValue(40320)
    )
    .addStringOption((opt) => opt.setName('reason').setDescription('السبب').setRequired(false)),

  new SlashCommandBuilder()
    .setName('untimeout')
    .setDescription('إلغاء التايم أوت عن عضو')
    .setDefaultMemberPermissions(PermissionFlagsBits.ModerateMembers)
    .addUserOption((opt) => opt.setName('user').setDescription('العضو').setRequired(true)),

  new SlashCommandBuilder()
    .setName('kick')
    .setDescription('طرد عضو من السيرفر')
    .setDefaultMemberPermissions(PermissionFlagsBits.KickMembers)
    .addUserOption((opt) => opt.setName('user').setDescription('العضو').setRequired(true))
    .addStringOption((opt) => opt.setName('reason').setDescription('السبب').setRequired(false)),

  new SlashCommandBuilder()
    .setName('ban')
    .setDescription('حظر عضو من السيرفر')
    .setDefaultMemberPermissions(PermissionFlagsBits.BanMembers)
    .addUserOption((opt) => opt.setName('user').setDescription('العضو').setRequired(true))
    .addStringOption((opt) => opt.setName('reason').setDescription('السبب').setRequired(false)),

  new SlashCommandBuilder()
    .setName('move')
    .setDescription('سحب عضو إلى روم صوتي')
    .setDefaultMemberPermissions(PermissionFlagsBits.MoveMembers)
    .addUserOption((opt) => opt.setName('user').setDescription('العضو').setRequired(true))
    .addChannelOption((opt) =>
      opt
        .setName('channel')
        .setDescription('الروم الصوتي')
        .addChannelTypes(ChannelType.GuildVoice)
        .setRequired(true)
    ),
];

client.once('ready', async () => {
  console.log('Online: ' + client.user.tag);

  try {
    const rest = new REST({ version: '10' }).setToken(TOKEN);
    await rest.put(Routes.applicationCommands(client.user.id), {
      body: commands.map((c) => c.toJSON()),
    });
    console.log('Slash commands registered.');
  } catch (err) {
    console.error('Failed to register slash commands:', err);
  }
});

client.on('guildMemberAdd', async (member) => {
  try {
    const guild = member.guild;
    const chId = state.cfg.welcomeChannelId || guild.systemChannelId;
    const channel =
      (chId ? await guild.channels.fetch(chId).catch(() => null) : null) ||
      guild.channels.cache.find(
        (c) =>
          c.type === ChannelType.GuildText &&
          c.permissionsFor(guild.members.me)?.has(PermissionFlagsBits.SendMessages)
      );

    if (!channel || !channel.isTextBased()) return;

    const template = state.cfg.welcomeMsg || 'أهلاً بك {user} في {server}! أنت العضو رقم {count}.';
    const content = template
      .replace(/\{user\}/g, '<@' + member.id + '>')
      .replace(/\{server\}/g, guild.name)
      .replace(/\{count\}/g, String(guild.memberCount || 0));

    await channel.send(content);
  } catch (err) {
    console.error('Welcome error:', err);
  }
});

client.on('interactionCreate', async (interaction) => {
  try {
    if (interaction.isButton()) {
      if (interaction.customId === 'open_ticket') {
        const guild = interaction.guild;
        if (!guild) return;

        const existing = guild.channels.cache.find(
          (c) => c.type === ChannelType.GuildText && c.topic === 'ticket:' + interaction.user.id
        );
        if (existing) {
          return interaction.reply({ content: 'لديك تذكرة مفتوحة بالفعل: <#' + existing.id + '>', ephemeral: true });
        }

        const overwrites = [
          { id: guild.roles.everyone.id, deny: [PermissionFlagsBits.ViewChannel] },
          {
            id: interaction.user.id,
            allow: [
              PermissionFlagsBits.ViewChannel,
              PermissionFlagsBits.SendMessages,
              PermissionFlagsBits.ReadMessageHistory,
            ],
          },
          {
            id: client.user.id,
            allow: [
              PermissionFlagsBits.ViewChannel,
              PermissionFlagsBits.SendMessages,
              PermissionFlagsBits.ManageChannels,
              PermissionFlagsBits.ReadMessageHistory,
            ],
          },
        ];

        if (state.cfg.roleId) {
          overwrites.push({
            id: state.cfg.roleId,
            allow: [
              PermissionFlagsBits.ViewChannel,
              PermissionFlagsBits.SendMessages,
              PermissionFlagsBits.ReadMessageHistory,
            ],
          });
        }

        const safeName =
          interaction.user.username
            .toLowerCase()
            .replace(/[^a-z0-9_-]/g, '')
            .slice(0, 15) || interaction.user.id.slice(-4);

        const ticketChannel = await guild.channels.create({
          name: 'ticket-' + safeName,
          type: ChannelType.GuildText,
          topic: 'ticket:' + interaction.user.id,
          permissionOverwrites: overwrites,
        });

        const welcomeText = (
          state.cfg.welcome || 'مرحباً بك {user} في تذكرتك، سيقوم فريق الإدارة بالرد عليك قريباً.'
        ).replace(/\{user\}/g, '<@' + interaction.user.id + '>');

        const closeRow = new ActionRowBuilder().addComponents(
          new ButtonBuilder().setCustomId('close_ticket').setLabel('إغلاق التذكرة').setStyle(ButtonStyle.Danger)
        );

        const mentionRole = state.cfg.roleId ? '<@&' + state.cfg.roleId + '>' : '';
        await ticketChannel.send({
          content: (mentionRole + ' <@' + interaction.user.id + '>\n' + welcomeText).trim(),
          components: [closeRow],
        });

        logAction('تم فتح تذكرة بواسطة ' + interaction.user.tag + ' (#' + ticketChannel.name + ').');
        return interaction.reply({
          content: 'تم إنشاء تذكرتك بنجاح: <#' + ticketChannel.id + '>',
          ephemeral: true,
        });
      }

      if (interaction.customId === 'close_ticket') {
        await interaction.reply({ content: 'سيتم إغلاق التذكرة خلال 3 ثوانٍ...' });
        const chName = interaction.channel?.name || 'ticket';
        setTimeout(() => {
          interaction.channel?.delete().catch(() => {});
        }, 3000);
        logAction('تم إغلاق تذكرة #' + chName + ' بواسطة ' + interaction.user.tag + '.');
      }
      return;
    }

    if (!interaction.isChatInputCommand()) return;

    const { commandName } = interaction;

    if (commandName === 'ticket-panel') {
      const emb = new EmbedBuilder()
        .setTitle(state.cfg.title || 'التذاكر')
        .setDescription(state.cfg.desc || 'اضغط على الزر لفتح تذكرة جديدة.')
        .setColor(0x5865f2);

      const row = new ActionRowBuilder().addComponents(
        new ButtonBuilder().setCustomId('open_ticket').setLabel('فتح تذكرة').setStyle(ButtonStyle.Primary)
      );

      await interaction.channel.send({ embeds: [emb], components: [row] });
      logAction('تم إرسال لوحة التذاكر عبر /ticket-panel في #' + interaction.channel.name + '.');
      return interaction.reply({ content: 'تم إرسال لوحة التذاكر بنجاح.', ephemeral: true });
    }

    if (commandName === 'rate') {
      const stars = interaction.options.getInteger('stars', true);
      const comment = interaction.options.getString('comment') || 'بدون تعليق';
      state.ratings.unshift({
        stars,
        comment,
        by: interaction.user.tag,
        time: new Date().toLocaleTimeString('en-GB', { hour: '2-digit', minute: '2-digit' }),
      });
      if (state.ratings.length > 40) state.ratings.pop();
      logAction('تم تسجيل تقييم (' + stars + '/5) عبر /rate من ' + interaction.user.tag + '.');
      return interaction.reply({
        content: '⭐'.repeat(stars) + ' **(' + stars + '/5)** — تم تسجيل تقييمك بنجاح: ' + comment,
      });
    }

    if (commandName === 'lock') {
      await interaction.channel.permissionOverwrites.edit(interaction.guild.roles.everyone, { SendMessages: false });
      logAction('تم قفل #' + interaction.channel.name + ' عبر /lock.');
      return interaction.reply({ content: 'تم قفل الروم بنجاح.' });
    }

    if (commandName === 'unlock') {
      await interaction.channel.permissionOverwrites.edit(interaction.guild.roles.everyone, { SendMessages: null });
      logAction('تم إلغاء قفل #' + interaction.channel.name + ' عبر /unlock.');
      return interaction.reply({ content: 'تم إلغاء قفل الروم بنجاح.' });
    }

    if (commandName === 'clear') {
      const amount = interaction.options.getInteger('amount', true);
      const deleted = await interaction.channel.bulkDelete(amount, true);
      logAction('تم حذف ' + deleted.size + ' رسالة في #' + interaction.channel.name + ' عبر /clear.');
      return interaction.reply({ content: 'تم حذف ' + deleted.size + ' رسالة.', ephemeral: true });
    }

    if (commandName === 'timeout') {
      const user = interaction.options.getUser('user', true);
      const minutes = interaction.options.getInteger('minutes', true);
      const reason = interaction.options.getString('reason') || 'بدون سبب';
      const member = await interaction.guild.members.fetch(user.id).catch(() => null);
      if (!member || !member.moderatable) {
        return interaction.reply({ content: 'تعذر إعطاء التايم أوت لهذا العضو.', ephemeral: true });
      }
      await member.timeout(minutes * 60 * 1000, reason);
      logAction('تم إعطاء ' + user.tag + ' تايم أوت لمدة ' + minutes + ' دقيقة (' + reason + ').');
      return interaction.reply({ content: 'تم إعطاء ' + user.tag + ' تايم أوت لمدة ' + minutes + ' دقيقة.' });
    }

    if (commandName === 'untimeout') {
      const user = interaction.options.getUser('user', true);
      const member = await interaction.guild.members.fetch(user.id).catch(() => null);
      if (!member || !member.moderatable) {
        return interaction.reply({ content: 'تعذر إلغاء التايم أوت عن هذا العضو.', ephemeral: true });
      }
      await member.timeout(null);
      logAction('تم إلغاء التايم أوت عن ' + user.tag + '.');
      return interaction.reply({ content: 'تم إلغاء التايم أوت عن ' + user.tag + '.' });
    }

    if (commandName === 'kick') {
      const user = interaction.options.getUser('user', true);
      const reason = interaction.options.getString('reason') || 'بدون سبب';
      const member = await interaction.guild.members.fetch(user.id).catch(() => null);
      if (!member || !member.kickable) {
        return interaction.reply({ content: 'تعذر طرد هذا العضو.', ephemeral: true });
      }
      await member.kick(reason);
      logAction('تم طرد ' + user.tag + ' (' + reason + ').');
      return interaction.reply({ content: 'تم طرد ' + user.tag + '.' });
    }

    if (commandName === 'ban') {
      const user = interaction.options.getUser('user', true);
      const reason = interaction.options.getString('reason') || 'بدون سبب';
      const member = await interaction.guild.members.fetch(user.id).catch(() => null);
      if (!member || !member.bannable) {
        return interaction.reply({ content: 'تعذر حظر هذا العضو.', ephemeral: true });
      }
      await member.ban({ reason });
      logAction('تم حظر ' + user.tag + ' (' + reason + ').');
      return interaction.reply({ content: 'تم حظر ' + user.tag + '.' });
    }

    if (commandName === 'move') {
      const user = interaction.options.getUser('user', true);
      const voiceCh = interaction.options.getChannel('channel', true);
      const member = await interaction.guild.members.fetch(user.id).catch(() => null);
      if (!member || !member.voice?.channel) {
        return interaction.reply({ content: 'العضو غير متواجد في أي روم صوتي.', ephemeral: true });
      }
      await member.voice.setChannel(voiceCh);
      logAction('تم سحب ' + user.tag + ' إلى ' + voiceCh.name + '.');
      return interaction.reply({ content: 'تم سحب ' + user.tag + ' إلى ' + voiceCh.name + '.' });
    }
  } catch (err) {
    console.error('Interaction error:', err);
    if (interaction.replied || interaction.deferred) {
      await interaction.followUp({ content: 'حدث خطأ أثناء تنفيذ الأمر.', ephemeral: true }).catch(() => {});
    } else {
      await interaction.reply({ content: 'حدث خطأ أثناء تنفيذ الأمر.', ephemeral: true }).catch(() => {});
    }
  }
});

client.on('messageCreate', async (message) => {
  if (!message.guild || message.author.bot) return;
  const content = message.content.trim();
  const parts = content.split(/\s+/);
  const cmd = parts[0];

  try {
    if (cmd === 'قفل') {
      if (!message.member?.permissions.has(PermissionFlagsBits.ManageChannels)) return;
      await message.channel.permissionOverwrites.edit(message.guild.roles.everyone, { SendMessages: false });
      logAction('تم قفل #' + message.channel.name + ' بالأمر النصي.');
      return message.reply('تم قفل الروم.');
    }

    if (cmd === 'فك' || cmd === 'الغاء' || content === 'فتح') {
      if (!message.member?.permissions.has(PermissionFlagsBits.ManageChannels)) return;
      await message.channel.permissionOverwrites.edit(message.guild.roles.everyone, { SendMessages: null });
      logAction('تم إلغاء قفل #' + message.channel.name + ' بالأمر النصي.');
      return message.reply('تم إلغاء قفل الروم.');
    }

    if (cmd === 'حذف') {
      if (!message.member?.permissions.has(PermissionFlagsBits.ManageMessages)) return;
      const num = Math.min(Math.max(Number(parts[1]) || 10, 1), 100);
      const deleted = await message.channel.bulkDelete(num, true);
      logAction('تم حذف ' + deleted.size + ' رسالة في #' + message.channel.name + ' بالأمر النصي.');
      const replyMsg = await message.channel.send('تم حذف ' + deleted.size + ' رسالة.');
      setTimeout(() => replyMsg.delete().catch(() => {}), 3000);
      return;
    }

    if (cmd === 'سحب') {
      if (!message.member?.permissions.has(PermissionFlagsBits.MoveMembers)) return;
      const target =
        message.mentions.members.first() ||
        (parts[1] ? await message.guild.members.fetch(parts[1]).catch(() => null) : null);
      const voiceTarget = message.member?.voice?.channel;
      if (!target || !target.voice?.channel || !voiceTarget) {
        return message.reply('تأكد من منشن العضو أو كتابة آيديه وتواجدك في روم صوتي.');
      }
      await target.voice.setChannel(voiceTarget);
      logAction('تم سحب ' + target.user.tag + ' إلى ' + voiceTarget.name + ' بالأمر النصي.');
      return message.reply('تم سحب ' + target.user.tag + ' إلى ' + voiceTarget.name + '.');
    }
  } catch (err) {
    console.error('Text command error:', err);
  }
});

registerDashboard(client, state);

client.login(TOKEN).catch((err) => {
  console.error('Bot login failed:', err);
  process.exit(1);
});

