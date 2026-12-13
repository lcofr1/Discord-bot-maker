const fs = require('fs');
const path = require('path');
const {
  Client,
  GatewayIntentBits,
  REST,
  Routes,
  SlashCommandBuilder,
  PermissionFlagsBits,
  ChannelType,
  EmbedBuilder,
} = require('discord.js');

const client = new Client({
  intents: [
    GatewayIntentBits.Guilds,
    GatewayIntentBits.GuildMessages,
    GatewayIntentBits.MessageContent,
    GatewayIntentBits.GuildMembers,
  ],
});

const CONFIG_PATH = path.join(__dirname, 'suggest-config.json');
const suggestChannels = fs.existsSync(CONFIG_PATH)
  ? JSON.parse(fs.readFileSync(CONFIG_PATH, 'utf8') || '{}')
  : {};

function saveSuggestConfig() {
  fs.writeFileSync(CONFIG_PATH, JSON.stringify(suggestChannels, null, 2));
}

const commands = [
  new SlashCommandBuilder()
    .setName('setup-suggest')
    .setDescription('تسطيب نظام الاقتراحات')
    .setDefaultMemberPermissions(PermissionFlagsBits.ManageChannels)
    .addChannelOption((o) =>
      o
        .setName('channel')
        .setDescription('روم الاقتراحات (اختياري)')
        .addChannelTypes(ChannelType.GuildText)
    ),
  new SlashCommandBuilder()
    .setName('timeout')
    .setDescription('تايم أوت لعضو')
    .setDefaultMemberPermissions(PermissionFlagsBits.ModerateMembers)
    .addUserOption((o) => o.setName('user').setDescription('العضو').setRequired(true))
    .addIntegerOption((o) =>
      o
        .setName('minutes')
        .setDescription('الدقائق')
        .setMinValue(1)
        .setMaxValue(40320)
        .setRequired(true)
    )
    .addStringOption((o) => o.setName('reason').setDescription('السبب')),
  new SlashCommandBuilder()
    .setName('untimeout')
    .setDescription('فك التايم أوت')
    .setDefaultMemberPermissions(PermissionFlagsBits.ModerateMembers)
    .addUserOption((o) => o.setName('user').setDescription('العضو').setRequired(true)),
  new SlashCommandBuilder()
    .setName('lock')
    .setDescription('قفل الروم')
    .setDefaultMemberPermissions(PermissionFlagsBits.ManageChannels),
  new SlashCommandBuilder()
    .setName('unlock')
    .setDescription('فتح الروم')
    .setDefaultMemberPermissions(PermissionFlagsBits.ManageChannels),
  new SlashCommandBuilder()
    .setName('ban')
    .setDescription('حظر عضو')
    .setDefaultMemberPermissions(PermissionFlagsBits.BanMembers)
    .addUserOption((o) => o.setName('user').setDescription('العضو').setRequired(true))
    .addStringOption((o) => o.setName('reason').setDescription('السبب')),
  new SlashCommandBuilder()
    .setName('move')
    .setDescription('سحب عضو لروم صوتي')
    .setDefaultMemberPermissions(PermissionFlagsBits.MoveMembers)
    .addUserOption((o) => o.setName('user').setDescription('العضو').setRequired(true))
    .addChannelOption((o) =>
      o
        .setName('voice_channel')
        .setDescription('الروم الصوتي')
        .addChannelTypes(ChannelType.GuildVoice)
        .setRequired(true)
    ),
  new SlashCommandBuilder()
    .setName('nick')
    .setDescription('تغيير اسم عضو')
    .setDefaultMemberPermissions(PermissionFlagsBits.ManageNicknames)
    .addUserOption((o) => o.setName('user').setDescription('العضو').setRequired(true))
    .addStringOption((o) => o.setName('name').setDescription('الاسم الجديد').setRequired(true)),
  new SlashCommandBuilder()
    .setName('warn')
    .setDescription('تحذير عضو في الخاص')
    .setDefaultMemberPermissions(PermissionFlagsBits.ModerateMembers)
    .addUserOption((o) => o.setName('user').setDescription('العضو').setRequired(true))
    .addStringOption((o) => o.setName('reason').setDescription('السبب')),
  new SlashCommandBuilder()
    .setName('clear')
    .setDescription('حذف رسائل')
    .setDefaultMemberPermissions(PermissionFlagsBits.ManageMessages)
    .addIntegerOption((o) =>
      o
        .setName('amount')
        .setDescription('العدد (1-100)')
        .setMinValue(1)
        .setMaxValue(100)
        .setRequired(true)
    ),
].map((c) => c.toJSON());

const idFrom = (s) =>
  (s && (s.match(/^<[@#!]{1,2}(\d+)>$|^(\d{17,20})$/) || [])[1]) ||
  (s && (s.match(/^(\d{17,20})$/) || [])[1]) ||
  null;

async function setupSuggest(guild, ch) {
  const target =
    ch || (await guild.channels.create({ name: 'الاقتراحات', type: ChannelType.GuildText }));
  suggestChannels[guild.id] = target.id;
  saveSuggestConfig();
  await target.send({
    embeds: [
      new EmbedBuilder()
        .setTitle('نظام الاقتراحات')
        .setDescription('اكتب اقتراحك هنا مباشرة.')
        .setColor('#2f483b'),
    ],
  });
  return target;
}

async function warnUser(guild, targetUser, reason, modTag) {
  const embed = new EmbedBuilder()
    .setTitle('تنبيه وتحذير')
    .setDescription(`تم توجيه تحذير لك في سيرفر **${guild.name}**.`)
    .addFields({ name: 'السبب', value: reason || 'بدون سبب محدد' })
    .setColor('#2f483b')
    .setFooter({ text: `بواسطة ${modTag}` })
    .setTimestamp();
  return targetUser
    .send({ embeds: [embed] })
    .then(() => true)
    .catch(() => false);
}

client.once('ready', async () => {
  console.log(`Logged in as ${client.user.tag}`);
  const token = process.env.DISCORD_TOKEN || process.env.TOKEN;
  const clientId = process.env.CLIENT_ID || client.user.id;
  const rest = new REST({ version: '10' }).setToken(token);
  const route = process.env.GUILD_ID
    ? Routes.applicationGuildCommands(clientId, process.env.GUILD_ID)
    : Routes.applicationCommands(clientId);
  await rest.put(route, { body: commands }).catch(console.error);
});

client.on('messageCreate', async (message) => {
  if (message.author.bot || !message.guild) return;
  const raw = message.content.trim();
  if (!raw) return;

  if (suggestChannels[message.guild.id] === message.channel.id) {
    await message.delete().catch(() => {});
    const msg = await message.channel.send({
      embeds: [
        new EmbedBuilder()
          .setTitle('اقتراح جديد')
          .setDescription(raw)
          .setColor('#2f483b')
          .setFooter({ text: `بواسطة ${message.author.tag}` })
          .setTimestamp(),
      ],
    });
    await msg.react('👍').catch(() => {});
    await msg.react('👎').catch(() => {});
    return;
  }

  const args = raw.split(/\s+/);
  const cmd = args[0];
  const two = args.slice(0, 2).join(' ');

  try {
    if (two === 'تسطيب الاقتراحات') {
      if (!message.member?.permissions.has(PermissionFlagsBits.ManageChannels)) return;
      const ch = message.guild.channels.cache.get(idFrom(args[2]));
      const target = await setupSuggest(message.guild, ch);
      return void (await message.reply(`تم التسطيب في ${target}.`));
    }
    if (cmd === 'مسح' || cmd === 'حذف') {
      if (!message.member?.permissions.has(PermissionFlagsBits.ManageMessages)) return;
      const n = Math.min(Math.max(parseInt(args[1], 10) || 10, 1), 100);
      const list = await message.channel.messages.fetch({ limit: Math.min(n + 1, 100) });
      const del = await message.channel.bulkDelete(list, true);
      const cMsg = await message.channel.send(`تم حذف ${Math.max(del.size - 1, 0)} رسالة.`);
      setTimeout(() => cMsg.delete().catch(() => {}), 3000);
      return;
    }
    if (cmd === 'تحذير') {
      if (!message.member?.permissions.has(PermissionFlagsBits.ModerateMembers)) return;
      const m = await message.guild.members.fetch(idFrom(args[1])).catch(() => null);
      if (!m) return void (await message.reply('اكتب: `تحذير @عضو [السبب]`'));
      const reason = args.slice(2).join(' ') || 'بدون سبب محدد';
      const sent = await warnUser(message.guild, m.user, reason, message.author.tag);
      return void (await message.reply(
        sent
          ? `تم إرسال التحذير لـ ${m.user.tag} في الخاص.`
          : `تم تسجيل التحذير لـ ${m.user.tag} (الخاص مقفل).`
      ));
    }
    if (cmd === 'ق' || cmd === 'قفل') {
      if (!message.member?.permissions.has(PermissionFlagsBits.ManageChannels)) return;
      await message.channel.permissionOverwrites.edit(message.guild.roles.everyone, {
        SendMessages: false,
      });
      return void (await message.reply('تم قفل الروم.'));
    }
    if (cmd === 'ف' || cmd === 'فتح') {
      if (!message.member?.permissions.has(PermissionFlagsBits.ManageChannels)) return;
      await message.channel.permissionOverwrites.edit(message.guild.roles.everyone, {
        SendMessages: null,
      });
      return void (await message.reply('تم فتح الروم.'));
    }
    if (cmd === 'تايم') {
      if (!message.member?.permissions.has(PermissionFlagsBits.ModerateMembers)) return;
      const m = await message.guild.members.fetch(idFrom(args[1])).catch(() => null);
      if (!m) return void (await message.reply('اكتب: `تايم @عضو [دقائق] [سبب]`'));
      const mins = Math.min(Math.max(parseInt(args[2], 10) || 10, 1), 40320);
      const reason =
        args.slice(!Number.isNaN(parseInt(args[2], 10)) ? 3 : 2).join(' ') || 'بدون سبب محدد';
      await m.timeout(mins * 60 * 1000, reason);
      return void (await message.reply(`تم إعطاء ${m.user.tag} تايم أوت ${mins} دقيقة.`));
    }
    if (two === 'فك التايم') {
      if (!message.member?.permissions.has(PermissionFlagsBits.ModerateMembers)) return;
      const m = await message.guild.members.fetch(idFrom(args[2])).catch(() => null);
      if (!m) return void (await message.reply('اكتب: `فك التايم @عضو`'));
      await m.timeout(null);
      return void (await message.reply(`تم فك التايم أوت عن ${m.user.tag}.`));
    }
    if (cmd === 'انقلع' || cmd === 'باند') {
      if (!message.member?.permissions.has(PermissionFlagsBits.BanMembers)) return;
      const uid = idFrom(args[1]);
      if (!uid) return void (await message.reply(`اكتب: \`${cmd} @عضو [سبب]\``));
      await message.guild.members.ban(uid, { reason: args.slice(2).join(' ') || 'بدون سبب محدد' });
      return void (await message.reply(`تم حظر <@${uid}>.`));
    }
    if (cmd === 'سحب') {
      if (!message.member?.permissions.has(PermissionFlagsBits.MoveMembers)) return;
      const m = await message.guild.members.fetch(idFrom(args[1])).catch(() => null);
      const vc =
        message.guild.channels.cache.get(idFrom(args[2])) || message.member.voice.channel;
      if (!m || !vc || vc.type !== ChannelType.GuildVoice)
        return void (await message.reply('اكتب: `سحب @عضو [ايدي_الروم_الصوتي]`'));
      await m.voice.setChannel(vc);
      return void (await message.reply(`تم سحب ${m.user.tag} إلى ${vc.name}.`));
    }
    if (cmd === 'اسم') {
      if (!message.member?.permissions.has(PermissionFlagsBits.ManageNicknames)) return;
      const m = await message.guild.members.fetch(idFrom(args[1])).catch(() => null);
      const name = args.slice(2).join(' ').trim();
      if (!m || !name) return void (await message.reply('اكتب: `اسم @عضو الاسم الجديد`'));
      await m.setNickname(name);
      return void (await message.reply(`تم تغيير اسم ${m.user.tag} إلى **${name}**.`));
    }
  } catch (e) {
    console.error(e);
    await message
      .reply('تعذر تنفيذ الأمر، تحقق من صلاحيات البوت وترتيب رتبته.')
      .catch(() => {});
  }
});

client.on('interactionCreate', async (interaction) => {
  if (!interaction.isChatInputCommand()) return;
  const { commandName: n, guild, channel, options, user } = interaction;
  try {
    if (n === 'setup-suggest') {
      const t = await setupSuggest(guild, options.getChannel('channel'));
      return void (await interaction.reply({
        content: `تم التسطيب في ${t}.`,
        ephemeral: true,
      }));
    }
    if (n === 'timeout') {
      const m = await guild.members.fetch(options.getUser('user', true).id);
      const mins = options.getInteger('minutes', true);
      await m.timeout(mins * 60 * 1000, options.getString('reason') || 'بدون سبب محدد');
      return void (await interaction.reply(`تم إعطاء ${m.user.tag} تايم أوت ${mins} دقيقة.`));
    }
    if (n === 'untimeout') {
      const m = await guild.members.fetch(options.getUser('user', true).id);
      await m.timeout(null);
      return void (await interaction.reply(`تم فك التايم أوت عن ${m.user.tag}.`));
    }
    if (n === 'lock' || n === 'unlock') {
      await channel.permissionOverwrites.edit(guild.roles.everyone, {
        SendMessages: n === 'lock' ? false : null,
      });
      return void (await interaction.reply(n === 'lock' ? 'تم قفل الروم.' : 'تم فتح الروم.'));
    }
    if (n === 'ban') {
      const u = options.getUser('user', true);
      await guild.members.ban(u.id, { reason: options.getString('reason') || 'بدون سبب محدد' });
      return void (await interaction.reply(`تم حظر ${u.tag}.`));
    }
    if (n === 'move') {
      const m = await guild.members.fetch(options.getUser('user', true).id);
      const vc = options.getChannel('voice_channel', true);
      await m.voice.setChannel(vc);
      return void (await interaction.reply(`تم سحب ${m.user.tag} إلى ${vc.name}.`));
    }
    if (n === 'nick') {
      const m = await guild.members.fetch(options.getUser('user', true).id);
      const name = options.getString('name', true);
      await m.setNickname(name);
      return void (await interaction.reply(`تم تغيير اسم ${m.user.tag} إلى **${name}**.`));
    }
    if (n === 'warn') {
      const u = options.getUser('user', true);
      const sent = await warnUser(
        guild,
        u,
        options.getString('reason') || 'بدون سبب محدد',
        user.tag
      );
      return void (await interaction.reply(
        sent
          ? `تم إرسال التحذير لـ ${u.tag} في الخاص.`
          : `تم تسجيل التحذير لـ ${u.tag} (الخاص مقفل).`
      ));
    }
    if (n === 'clear') {
      const del = await channel.bulkDelete(options.getInteger('amount', true), true);
      return void (await interaction.reply({
        content: `تم حذف ${del.size} رسالة.`,
        ephemeral: true,
      }));
    }
  } catch (e) {
    console.error(e);
    await interaction
      .reply({
        content: 'تعذر تنفيذ الأمر، تحقق من صلاحيات البوت وترتيب رتبته.',
        ephemeral: true,
      })
      .catch(() => {});
  }
});

const token = process.env.DISCORD_TOKEN || process.env.TOKEN;
if (!token) {
  console.error('Missing DISCORD_TOKEN');
  process.exit(1);
}
client.login(token).catch((e) => console.error('Login failed:', e.message));
