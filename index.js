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

function loadConfig() {
  try {
    if (fs.existsSync(CONFIG_PATH)) {
      return JSON.parse(fs.readFileSync(CONFIG_PATH, 'utf8'));
    }
  } catch (err) {
    console.error('Failed to load suggest config:', err);
  }
  return {};
}

function saveConfig(data) {
  try {
    fs.writeFileSync(CONFIG_PATH, JSON.stringify(data, null, 2));
  } catch (err) {
    console.error('Failed to save suggest config:', err);
  }
}

const suggestChannels = loadConfig();

const commands = [
  new SlashCommandBuilder()
    .setName('setup-suggest')
    .setDescription('تسطيب نظام الاقتراحات وتحديد أو إنشاء روم الاقتراحات')
    .setDefaultMemberPermissions(PermissionFlagsBits.ManageChannels)
    .addChannelOption((opt) =>
      opt
        .setName('channel')
        .setDescription('اختر روم موجود (أو اتركه لإنشاء روم اقتراحات جديد تلقائياً)')
        .addChannelTypes(ChannelType.GuildText)
        .setRequired(false)
    ),

  new SlashCommandBuilder()
    .setName('timeout')
    .setDescription('إعطاء تايم أوت لعضو')
    .setDefaultMemberPermissions(PermissionFlagsBits.ModerateMembers)
    .addUserOption((opt) =>
      opt.setName('user').setDescription('العضو').setRequired(true)
    )
    .addIntegerOption((opt) =>
      opt
        .setName('minutes')
        .setDescription('المدة بالدقائق')
        .setMinValue(1)
        .setMaxValue(40320)
        .setRequired(true)
    )
    .addStringOption((opt) =>
      opt.setName('reason').setDescription('السبب').setRequired(false)
    ),

  new SlashCommandBuilder()
    .setName('untimeout')
    .setDescription('فك التايم أوت عن عضو')
    .setDefaultMemberPermissions(PermissionFlagsBits.ModerateMembers)
    .addUserOption((opt) =>
      opt.setName('user').setDescription('العضو').setRequired(true)
    ),

  new SlashCommandBuilder()
    .setName('lock')
    .setDescription('قفل الروم الحالي')
    .setDefaultMemberPermissions(PermissionFlagsBits.ManageChannels),

  new SlashCommandBuilder()
    .setName('unlock')
    .setDescription('فتح الروم الحالي')
    .setDefaultMemberPermissions(PermissionFlagsBits.ManageChannels),

  new SlashCommandBuilder()
    .setName('ban')
    .setDescription('حظر عضو من السيرفر')
    .setDefaultMemberPermissions(PermissionFlagsBits.BanMembers)
    .addUserOption((opt) =>
      opt.setName('user').setDescription('العضو').setRequired(true)
    )
    .addStringOption((opt) =>
      opt.setName('reason').setDescription('السبب').setRequired(false)
    ),

  new SlashCommandBuilder()
    .setName('move')
    .setDescription('سحب عضو إلى روم صوتي')
    .setDefaultMemberPermissions(PermissionFlagsBits.MoveMembers)
    .addUserOption((opt) =>
      opt.setName('user').setDescription('العضو').setRequired(true)
    )
    .addChannelOption((opt) =>
      opt
        .setName('voice_channel')
        .setDescription('الروم الصوتي')
        .addChannelTypes(ChannelType.GuildVoice)
        .setRequired(true)
    ),

  new SlashCommandBuilder()
    .setName('nick')
    .setDescription('تغيير اسم عضو في السيرفر')
    .setDefaultMemberPermissions(PermissionFlagsBits.ManageNicknames)
    .addUserOption((opt) =>
      opt.setName('user').setDescription('العضو').setRequired(true)
    )
    .addStringOption((opt) =>
      opt.setName('name').setDescription('الاسم الجديد').setRequired(true)
    ),

  new SlashCommandBuilder()
    .setName('warn')
    .setDescription('إرسال تحذير لعضو على الخاص')
    .setDefaultMemberPermissions(PermissionFlagsBits.ModerateMembers)
    .addUserOption((opt) =>
      opt.setName('user').setDescription('العضو').setRequired(true)
    )
    .addStringOption((opt) =>
      opt.setName('reason').setDescription('السبب').setRequired(false)
    ),

  new SlashCommandBuilder()
    .setName('clear')
    .setDescription('حذف رسائل من الروم الحالي')
    .setDefaultMemberPermissions(PermissionFlagsBits.ManageMessages)
    .addIntegerOption((opt) =>
      opt
        .setName('amount')
        .setDescription('عدد الرسائل (1 - 100)')
        .setMinValue(1)
        .setMaxValue(100)
        .setRequired(true)
    ),
].map((cmd) => cmd.toJSON());

async function registerSlashCommands(token, clientId) {
  const rest = new REST({ version: '10' }).setToken(token);
  const guildId = process.env.GUILD_ID;

  if (guildId) {
    await rest.put(Routes.applicationGuildCommands(clientId, guildId), {
      body: commands,
    });
    console.log(`Registered ${commands.length} slash commands for guild ${guildId}`);
  } else {
    await rest.put(Routes.applicationCommands(clientId), {
      body: commands,
    });
    console.log(`Registered ${commands.length} global slash commands`);
  }
}

function extractUserId(tokenStr) {
  if (!tokenStr) return null;
  const match = tokenStr.match(/^<@!?(\d+)>$|^(\d{17,20})$/);
  return match ? match[1] || match[2] : null;
}

function extractChannelId(tokenStr) {
  if (!tokenStr) return null;
  const match = tokenStr.match(/^<#(\d+)>$|^(\d{17,20})$/);
  return match ? match[1] || match[2] : null;
}

async function setupSuggestionRoom(guild, providedChannel) {
  let targetChannel = providedChannel;
  if (!targetChannel) {
    targetChannel = await guild.channels.create({
      name: 'الاقتراحات',
      type: ChannelType.GuildText,
      reason: 'تسطيب نظام الاقتراحات',
    });
  }

  suggestChannels[guild.id] = targetChannel.id;
  saveConfig(suggestChannels);

  const setupEmbed = new EmbedBuilder()
    .setTitle('نظام الاقتراحات')
    .setDescription('اكتب اقتراحك مباشرة هنا في هذا الروم وسيتم تحويله تلقائياً.')
    .setColor('#2f483b');

  await targetChannel.send({ embeds: [setupEmbed] });
  return targetChannel;
}

async function sendWarningDm(guild, targetUser, reason, moderatorTag) {
  const dmEmbed = new EmbedBuilder()
    .setTitle('تنبيه وتحذير')
    .setDescription(`لقد تم توجيه تحذير لك في سيرفر **${guild.name}**.`)
    .addFields({ name: 'السبب', value: reason })
    .setColor('#2f483b')
    .setFooter({ text: `بواسطة ${moderatorTag}` })
    .setTimestamp();

  let dmSent = true;
  await targetUser.send({ embeds: [dmEmbed] }).catch(() => {
    dmSent = false;
  });
  return dmSent;
}

client.once('ready', async () => {
  console.log(`Logged in as ${client.user.tag}`);
  const token = process.env.DISCORD_TOKEN || process.env.TOKEN;
  const clientId = process.env.CLIENT_ID || client.user.id;
  try {
    await registerSlashCommands(token, clientId);
  } catch (err) {
    console.error('Failed to register slash commands:', err);
  }
});

client.on('messageCreate', async (message) => {
  if (message.author.bot || !message.guild) return;

  const rawContent = message.content.trim();
  if (!rawContent) return;

  const savedSuggestChannelId = suggestChannels[message.guild.id];
  if (savedSuggestChannelId && message.channel.id === savedSuggestChannelId) {
    try {
      const embed = new EmbedBuilder()
        .setTitle('اقتراح جديد')
        .setDescription(rawContent)
        .setColor('#2f483b')
        .setFooter({ text: `بواسطة ${message.author.tag}` })
        .setTimestamp();

      await message.delete().catch(() => {});
      const sentMsg = await message.channel.send({ embeds: [embed] });
      await sentMsg.react('👍').catch(() => {});
      await sentMsg.react('👎').catch(() => {});
    } catch (err) {
      console.error('Auto suggest error:', err);
    }
    return;
  }

  const args = rawContent.split(/\s+/);
  const firstWord = args[0];
  const twoWords = args.slice(0, 2).join(' ');

  try {
    if (twoWords === 'تسطيب الاقتراحات') {
      if (!message.member?.permissions.has(PermissionFlagsBits.ManageChannels)) {
        await message.reply('ما عندك صلاحية تسطيب نظام الاقتراحات.').catch(() => {});
        return;
      }
      const chId = extractChannelId(args[2]);
      const chosenChannel = chId ? message.guild.channels.cache.get(chId) : null;
      const targetChannel = await setupSuggestionRoom(message.guild, chosenChannel);
      await message.reply(`تم تسطيب نظام الاقتراحات بنجاح في ${targetChannel}.`);
      return;
    }

    if (firstWord === 'مسح' || firstWord === 'حذف') {
      if (!message.member?.permissions.has(PermissionFlagsBits.ManageMessages)) {
        await message.reply('ما عندك صلاحية حذف الرسائل.').catch(() => {});
        return;
      }

      const parsedAmount = parseInt(args[1], 10);
      const count = !Number.isNaN(parsedAmount)
        ? Math.min(Math.max(parsedAmount, 1), 100)
        : 10;
      const fetchLimit = Math.min(count + 1, 100);

      const messagesToDelete = await message.channel.messages.fetch({ limit: fetchLimit });
      const deleted = await message.channel.bulkDelete(messagesToDelete, true);
      const actualDeleted = Math.max(deleted.size - 1, 0);

      const confirmMsg = await message.channel.send(`تم حذف ${actualDeleted} رسالة.`);
      setTimeout(() => confirmMsg.delete().catch(() => {}), 3000);
      return;
    }

    if (firstWord === 'تحذير') {
      if (!message.member?.permissions.has(PermissionFlagsBits.ModerateMembers)) {
        await message.reply('ما عندك صلاحية إعطاء تحذيرات.').catch(() => {});
        return;
      }

      const targetId = extractUserId(args[1]);
      if (!targetId) {
        await message.reply('اكتب الأمر كذا: `تحذير @عضو [السبب]`').catch(() => {});
        return;
      }

      const reason = args.slice(2).join(' ').trim() || 'بدون سبب محدد';
      const member = await message.guild.members.fetch(targetId).catch(() => null);
      if (!member) {
        await message.reply('ما لقيت العضو في السيرفر.').catch(() => {});
        return;
      }

      const dmSent = await sendWarningDm(message.guild, member.user, reason, message.author.tag);
      if (dmSent) {
        await message.reply(
          `تم إرسال التحذير إلى ${member.user.tag} في الخاص. السبب: **${reason}**`
        );
      } else {
        await message.reply(
          `تم تسجيل التحذير لـ ${member.user.tag}، لكن الخاص عنده مقفل وما قدرت أرسله رسالة.`
        );
      }
      return;
    }

    if (firstWord === 'قفل') {
      if (!message.member?.permissions.has(PermissionFlagsBits.ManageChannels)) {
        await message.reply('ما عندك صلاحية قفل الرومات.').catch(() => {});
        return;
      }
      await message.channel.permissionOverwrites.edit(message.guild.roles.everyone, {
        SendMessages: false,
      });
      await message.reply('تم قفل الروم.');
      return;
    }

    if (firstWord === 'فتح') {
      if (!message.member?.permissions.has(PermissionFlagsBits.ManageChannels)) {
        await message.reply('ما عندك صلاحية فتح الرومات.').catch(() => {});
        return;
      }
      await message.channel.permissionOverwrites.edit(message.guild.roles.everyone, {
        SendMessages: null,
      });
      await message.reply('تم فتح الروم.');
      return;
    }

    if (firstWord === 'ف') {
      if (!message.member?.permissions.has(PermissionFlagsBits.ManageChannels)) {
        await message.reply('ما عندك صلاحية قفل أو فتح الرومات.').catch(() => {});
        return;
      }
      const everyoneOverwrite = message.channel.permissionOverwrites.cache.get(
        message.guild.roles.everyone.id
      );
      const isLocked = everyoneOverwrite?.deny.has(PermissionFlagsBits.SendMessages);

      if (isLocked) {
        await message.channel.permissionOverwrites.edit(message.guild.roles.everyone, {
          SendMessages: null,
        });
        await message.reply('تم فتح الروم.');
      } else {
        await message.channel.permissionOverwrites.edit(message.guild.roles.everyone, {
          SendMessages: false,
        });
        await message.reply('تم قفل الروم.');
      }
      return;
    }

    if (firstWord === 'تايم') {
      if (!message.member?.permissions.has(PermissionFlagsBits.ModerateMembers)) {
        await message.reply('ما عندك صلاحية التايم أوت.').catch(() => {});
        return;
      }
      const targetId = extractUserId(args[1]);
      if (!targetId) {
        await message.reply('اكتب الأمر كذا: `تايم @عضو [المدة بالدقائق] [السبب]`').catch(() => {});
        return;
      }
      const minutesInput = parseInt(args[2], 10);
      const minutes =
        !Number.isNaN(minutesInput) && minutesInput > 0 ? Math.min(minutesInput, 40320) : 10;
      const reasonStartIndex = !Number.isNaN(minutesInput) && minutesInput > 0 ? 3 : 2;
      const reason = args.slice(reasonStartIndex).join(' ') || 'بدون سبب محدد';

      const member = await message.guild.members.fetch(targetId).catch(() => null);
      if (!member) {
        await message.reply('ما لقيت العضو في السيرفر.').catch(() => {});
        return;
      }

      await member.timeout(minutes * 60 * 1000, reason);
      await message.reply(`تم إعطاء ${member.user.tag} تايم أوت لمدة ${minutes} دقيقة.`);
      return;
    }

    if (twoWords === 'فك التايم') {
      if (!message.member?.permissions.has(PermissionFlagsBits.ModerateMembers)) {
        await message.reply('ما عندك صلاحية فك التايم أوت.').catch(() => {});
        return;
      }
      const targetId = extractUserId(args[2]);
      if (!targetId) {
        await message.reply('اكتب الأمر كذا: `فك التايم @عضو`').catch(() => {});
        return;
      }
      const member = await message.guild.members.fetch(targetId).catch(() => null);
      if (!member) {
        await message.reply('ما لقيت العضو في السيرفر.').catch(() => {});
        return;
      }

      await member.timeout(null);
      await message.reply(`تم فك التايم أوت عن ${member.user.tag}.`);
      return;
    }

    if (firstWord === 'انقلع' || firstWord === 'باند') {
      if (!message.member?.permissions.has(PermissionFlagsBits.BanMembers)) {
        await message.reply('ما عندك صلاحية الباند.').catch(() => {});
        return;
      }
      const targetId = extractUserId(args[1]);
      if (!targetId) {
        await message.reply(`اكتب الأمر كذا: \`${firstWord} @عضو [السبب]\``).catch(() => {});
        return;
      }
      const reason = args.slice(2).join(' ') || 'بدون سبب محدد';
      await message.guild.members.ban(targetId, { reason });
      await message.reply(`تم حظر العضو (<@${targetId}>).`);
      return;
    }

    if (firstWord === 'سحب') {
      if (!message.member?.permissions.has(PermissionFlagsBits.MoveMembers)) {
        await message.reply('ما عندك صلاحية سحب الأعضاء.').catch(() => {});
        return;
      }
      const targetId = extractUserId(args[1]);
      if (!targetId) {
        await message.reply('اكتب الأمر كذا: `سحب @عضو [ايدي_الروم_الصوتي]`').catch(() => {});
        return;
      }

      const member = await message.guild.members.fetch(targetId).catch(() => null);
      if (!member) {
        await message.reply('ما لقيت العضو في السيرفر.').catch(() => {});
        return;
      }

      const requestedVoiceId = extractChannelId(args[2]);
      const targetVoice = requestedVoiceId
        ? message.guild.channels.cache.get(requestedVoiceId)
        : message.member.voice.channel;

      if (!targetVoice || targetVoice.type !== ChannelType.GuildVoice) {
        await message.reply('ادخل روم صوتي أو اكتب آيدي روم صوتي صحيح.').catch(() => {});
        return;
      }

      await member.voice.setChannel(targetVoice);
      await message.reply(`تم سحب ${member.user.tag} إلى ${targetVoice.name}.`);
      return;
    }

    if (firstWord === 'اسم') {
      if (!message.member?.permissions.has(PermissionFlagsBits.ManageNicknames)) {
        await message.reply('ما عندك صلاحية تغيير الأسماء.').catch(() => {});
        return;
      }
      const targetId = extractUserId(args[1]);
      const newNickname = args.slice(2).join(' ').trim();

      if (!targetId || !newNickname) {
        await message.reply('اكتب الأمر كذا: `اسم @عضو الاسم الجديد`').catch(() => {});
        return;
      }

      const member = await message.guild.members.fetch(targetId).catch(() => null);
      if (!member) {
        await message.reply('ما لقيت العضو في السيرفر.').catch(() => {});
        return;
      }

      await member.setNickname(newNickname);
      await message.reply(`تم تغيير اسم ${member.user.tag} إلى **${newNickname}**.`);
    }
  } catch (err) {
    console.error('Command execution error:', err);
    await message.reply('تعذر تنفيذ الأمر، تحقق من صلاحيات البوت وترتيب رتبته.').catch(() => {});
  }
});

client.on('interactionCreate', async (interaction) => {
  if (!interaction.isChatInputCommand()) return;

  const { commandName, guild, channel, options, user } = interaction;

  try {
    if (commandName === 'setup-suggest') {
      const providedChannel = options.getChannel('channel');
      const targetChannel = await setupSuggestionRoom(guild, providedChannel);
      await interaction.reply({
        content: `تم تسطيب نظام الاقتراحات بنجاح في ${targetChannel}.`,
        ephemeral: true,
      });
      return;
    }

    if (commandName === 'timeout') {
      const targetUser = options.getUser('user', true);
      const minutes = options.getInteger('minutes', true);
      const reason = options.getString('reason') || 'بدون سبب محدد';
      const member = await guild.members.fetch(targetUser.id);
      await member.timeout(minutes * 60 * 1000, reason);
      await interaction.reply({
        content: `تم إعطاء ${targetUser.tag} تايم أوت لمدة ${minutes} دقيقة.`,
      });
      return;
    }

    if (commandName === 'untimeout') {
      const targetUser = options.getUser('user', true);
      const member = await guild.members.fetch(targetUser.id);
      await member.timeout(null);
      await interaction.reply({
        content: `تم فك التايم أوت عن ${targetUser.tag}.`,
      });
      return;
    }

    if (commandName === 'lock') {
      await channel.permissionOverwrites.edit(guild.roles.everyone, {
        SendMessages: false,
      });
      await interaction.reply({ content: 'تم قفل الروم.' });
      return;
    }

    if (commandName === 'unlock') {
      await channel.permissionOverwrites.edit(guild.roles.everyone, {
        SendMessages: null,
      });
      await interaction.reply({ content: 'تم فتح الروم.' });
      return;
    }

    if (commandName === 'ban') {
      const targetUser = options.getUser('user', true);
      const reason = options.getString('reason') || 'بدون سبب محدد';
      await guild.members.ban(targetUser.id, { reason });
      await interaction.reply({
        content: `تم حظر ${targetUser.tag} من السيرفر.`,
      });
      return;
    }

    if (commandName === 'move') {
      const targetUser = options.getUser('user', true);
      const voiceChannel = options.getChannel('voice_channel', true);
      const member = await guild.members.fetch(targetUser.id);
      await member.voice.setChannel(voiceChannel);
      await interaction.reply({
        content: `تم سحب ${targetUser.tag} إلى ${voiceChannel.name}.`,
      });
      return;
    }

    if (commandName === 'nick') {
      const targetUser = options.getUser('user', true);
      const newName = options.getString('name', true);
      const member = await guild.members.fetch(targetUser.id);
      await member.setNickname(newName);
      await interaction.reply({
        content: `تم تغيير اسم ${targetUser.tag} إلى **${newName}**.`,
      });
      return;
    }

    if (commandName === 'warn') {
      const targetUser = options.getUser('user', true);
      const reason = options.getString('reason') || 'بدون سبب محدد';
      const dmSent = await sendWarningDm(guild, targetUser, reason, user.tag);
      if (dmSent) {
        await interaction.reply({
          content: `تم إرسال التحذير إلى ${targetUser.tag} في الخاص. السبب: **${reason}**`,
        });
      } else {
        awai
