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

const commands = [
  new SlashCommandBuilder()
    .setName('say')
    .setDescription('إرسال رسالة عبر البوت')
    .setDefaultMemberPermissions(PermissionFlagsBits.ManageMessages)
    .addStringOption((opt) =>
      opt.setName('message').setDescription('نص الرسالة').setRequired(true)
    )
    .addChannelOption((opt) =>
      opt
        .setName('channel')
        .setDescription('الروم المستهدف (اختياري)')
        .addChannelTypes(ChannelType.GuildText, ChannelType.GuildAnnouncement)
    ),

  new SlashCommandBuilder()
    .setName('suggest')
    .setDescription('إرسال اقتراح جديد')
    .addStringOption((opt) =>
      opt.setName('suggestion').setDescription('اكتب اقتراحك').setRequired(true)
    )
    .addChannelOption((opt) =>
      opt
        .setName('channel')
        .setDescription('روم الاقتراحات (اختياري)')
        .addChannelTypes(ChannelType.GuildText)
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
    .setName('kick')
    .setDescription('إخراج عضو من السيرفر')
    .setDefaultMemberPermissions(PermissionFlagsBits.KickMembers)
    .addUserOption((opt) =>
      opt.setName('user').setDescription('العضو').setRequired(true)
    )
    .addStringOption((opt) =>
      opt.setName('reason').setDescription('السبب').setRequired(false)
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

client.on('interactionCreate', async (interaction) => {
  if (!interaction.isChatInputCommand()) return;

  const { commandName, guild, channel, options, user } = interaction;

  try {
    if (commandName === 'say') {
      const text = options.getString('message', true);
      const targetChannel = options.getChannel('channel') || channel;
      await targetChannel.send(text);
      await interaction.reply({ content: 'تم إرسال الرسالة.', ephemeral: true });
      return;
    }

    if (commandName === 'suggest') {
      const suggestionText = options.getString('suggestion', true);
      const targetChannel = options.getChannel('channel') || channel;

      const embed = new EmbedBuilder()
        .setTitle('اقتراح جديد')
        .setDescription(suggestionText)
        .setColor(0x2f483b)
        .setFooter({ text: `بواسطة ${user.tag}` })
        .setTimestamp();

      const msg = await targetChannel.send({ embeds: [embed] });
      await msg.react('👍').catch(() => {});
      await msg.react('👎').catch(() => {});
      await interaction.reply({ content: 'تم إرسال اقتراحك بنجاح.', ephemeral: true });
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

    if (commandName === 'clear') {
      const amount = options.getInteger('amount', true);
      const deleted = await channel.bulkDelete(amount, true);
      await interaction.reply({
        content: `تم حذف ${deleted.size} رسالة.`,
        ephemeral: true,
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

    if (commandName === 'kick') {
      const targetUser = options.getUser('user', true);
      const reason = options.getString('reason') || 'بدون سبب محدد';
      const member = await guild.members.fetch(targetUser.id);
      await member.kick(reason);
      await interaction.reply({
        content: `تم إخراج ${targetUser.tag} من السيرفر.`,
      });
    }
  } catch (err) {
    console.error(`Error executing /${commandName}:`, err);
    const replyPayload = {
      content: 'تعذر تنفيذ الأمر، تحقق من صلاحيات البوت وترتيب رتبته.',
      ephemeral: true,
    };
    if (interaction.replied || interaction.deferred) {
      await interaction.followUp(replyPayload).catch(() => {});
    } else {
      await interaction.reply(replyPayload).catch(() => {});
    }
  }
});

const token = process.env.DISCORD_TOKEN || process.env.TOKEN;
if (!token) {
  console.error('Missing DISCORD_TOKEN in environment variables.');
  process.exit(1);
}

client.login(token).catch((err) => {
  console.error('Discord login failed:', err.message);
});
