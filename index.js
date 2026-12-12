require('dotenv').config();
const {
  Client,
  GatewayIntentBits,
  Events,
  REST,
  Routes,
  SlashCommandBuilder,
  PermissionFlagsBits,
  EmbedBuilder
} = require('discord.js');

const TOKEN = process.env.DISCORD_TOKEN || 'PUT_YOUR_BOT_TOKEN_HERE';
const WELCOME_CHANNEL_ID = process.env.WELCOME_CHANNEL_ID || '';

const client = new Client({
  intents: [
    GatewayIntentBits.Guilds,
    GatewayIntentBits.GuildMembers
  ]
});

const commands = [
  new SlashCommandBuilder()
    .setName('clear')
    .setDescription('مسح عدد من الرسائل من الروم الحالي')
    .addIntegerOption((opt) =>
      opt
        .setName('amount')
        .setDescription('عدد الرسائل (من 1 إلى 100)')
        .setMinValue(1)
        .setMaxValue(100)
        .setRequired(true)
    )
    .setDefaultMemberPermissions(PermissionFlagsBits.ManageMessages),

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
    .setDescription('إعطاء تايم أوت لعضو لمدة محددة')
    .addUserOption((opt) =>
      opt
        .setName('user')
        .setDescription('العضو المراد إعطاؤه تايم أوت')
        .setRequired(true)
    )
    .addIntegerOption((opt) =>
      opt
        .setName('minutes')
        .setDescription('المدة بالدقائق (من 1 إلى 40320)')
        .setMinValue(1)
        .setMaxValue(40320)
        .setRequired(true)
    )
    .addStringOption((opt) =>
      opt
        .setName('reason')
        .setDescription('السبب (اختياري)')
        .setRequired(false)
    )
    .setDefaultMemberPermissions(PermissionFlagsBits.ModerateMembers),

  new SlashCommandBuilder()
    .setName('kick')
    .setDescription('طرد عضو من السيرفر')
    .addUserOption((opt) =>
      opt
        .setName('user')
        .setDescription('العضو المراد طرده')
        .setRequired(true)
    )
    .addStringOption((opt) =>
      opt
        .setName('reason')
        .setDescription('السبب (اختياري)')
        .setRequired(false)
    )
    .setDefaultMemberPermissions(PermissionFlagsBits.KickMembers),

  new SlashCommandBuilder()
    .setName('ban')
    .setDescription('حظر عضو من السيرفر')
    .addUserOption((opt) =>
      opt
        .setName('user')
        .setDescription('العضو المراد حظره')
        .setRequired(true)
    )
    .addStringOption((opt) =>
      opt
        .setName('reason')
        .setDescription('السبب (اختياري)')
        .setRequired(false)
    )
    .setDefaultMemberPermissions(PermissionFlagsBits.BanMembers)
].map((cmd) => cmd.toJSON());

client.once(Events.ClientReady, async (readyClient) => {
  console.log(`✅ البوت شغال الآن باسم: ${readyClient.user.tag}`);

  try {
    const rest = new REST({ version: '10' }).setToken(TOKEN);
    await rest.put(
      Routes.applicationCommands(readyClient.user.id),
      { body: commands }
    );
    console.log('✅ تم تسجيل الأوامر الإدارية بنجاح.');
  } catch (err) {
    console.error('❌ فشل تسجيل الأوامر الإدارية:', err.message);
  }
});

client.on(Events.InteractionCreate, async (interaction) => {
  if (!interaction.isChatInputCommand()) return;

  try {
    if (interaction.commandName === 'clear') {
      const amount = interaction.options.getInteger('amount', true);
      if (!interaction.channel || !interaction.channel.isTextBased() || !('bulkDelete' in interaction.channel)) {
        await interaction.reply({ content: 'لا يمكن مسح الرسائل في هذا الروم.', ephemeral: true });
        return;
      }
      const deleted = await interaction.channel.bulkDelete(amount, true);
      await interaction.reply({
        content: `🧹 تم مسح **${deleted.size}** رسالة بنجاح.`,
        ephemeral: true
      });
      return;
    }

    if (interaction.commandName === 'lock') {
      if (!interaction.guild || !interaction.channel || !('permissionOverwrites' in interaction.channel)) {
        await interaction.reply({ content: 'لا يمكن قفل هذا الروم.', ephemeral: true });
        return;
      }
      await interaction.channel.permissionOverwrites.edit(interaction.guild.roles.everyone, {
        SendMessages: false
      });
      await interaction.reply('🔒 تم قفل الروم بنجاح.');
      return;
    }

    if (interaction.commandName === 'unlock') {
      if (!interaction.guild || !interaction.channel || !('permissionOverwrites' in interaction.channel)) {
        await interaction.reply({ content: 'لا يمكن فتح هذا الروم.', ephemeral: true });
        return;
      }
      await interaction.channel.permissionOverwrites.edit(interaction.guild.roles.everyone, {
        SendMessages: null
      });
      await interaction.reply('🔓 تم فتح الروم بنجاح.');
      return;
    }

    if (interaction.commandName === 'timeout') {
      if (!interaction.guild) {
        await interaction.reply({ content: 'هذا الأمر يعمل داخل السيرفرات فقط.', ephemeral: true });
        return;
      }
      const targetUser = interaction.options.getUser('user', true);
      const minutes = interaction.options.getInteger('minutes', true);
      const reason = interaction.options.getString('reason') || 'لم يتم تحديد سبب';

      const member = await interaction.guild.members.fetch(targetUser.id).catch(() => null);
      if (!member) {
        await interaction.reply({ content: 'لم أتمكن من العثور على هذا العضو في السيرفر.', ephemeral: true });
        return;
      }
      if (!member.moderatable) {
        await interaction.reply({
          content: 'لا أملك صلاحية إعطاء تايم أوت لهذا العضو (تحقق من ترتيب رتبة البوت وصلاحية Moderate Members).',
          ephemeral: true
        });
        return;
      }

      await member.timeout(minutes * 60 * 1000, reason);
      await interaction.reply(`⏳ تم إعطاء **${targetUser.tag}** تايم أوت لمدة **${minutes}** دقيقة.\n📝 السبب: **${reason}**`);
      return;
    }

    if (interaction.commandName === 'kick') {
      if (!interaction.guild) {
        await interaction.reply({ content: 'هذا الأمر يعمل داخل السيرفرات فقط.', ephemeral: true });
        return;
      }
      const targetUser = interaction.options.getUser('user', true);
      const reason = interaction.options.getString('reason') || 'لم يتم تحديد سبب';

      const member = await interaction.guild.members.fetch(targetUser.id).catch(() => null);
      if (!member) {
        await interaction.reply({ content: 'لم أتمكن من العثور على هذا العضو في السيرفر.', ephemeral: true });
        return;
      }
      if (!member.kickable) {
        await interaction.reply({
          content: 'لا أملك صلاحية طرد هذا العضو (تحقق من ترتيب رتبة البوت وصلاحية Kick Members).',
          ephemeral: true
        });
        return;
      }

      await member.kick(reason);
      await interaction.reply(`👢 تم طرد **${targetUser.tag}** من السيرفر.\n📝 السبب: **${reason}**`);
      return;
    }

    if (interaction.commandName === 'ban') {
      if (!interaction.guild) {
        await interaction.reply({ content: 'هذا الأمر يعمل داخل السيرفرات فقط.', ephemeral: true });
        return;
      }
      const targetUser = interaction.options.getUser('user', true);
      const reason = interaction.options.getString('reason') || 'لم يتم تحديد سبب';

      const member = await interaction.guild.members.fetch(targetUser.id).catch(() => null);
      if (member && !member.bannable) {
        await interaction.reply({
          content: 'لا أملك صلاحية حظر هذا العضو (تحقق من ترتيب رتبة البوت وصلاحية Ban Members).',
          ephemeral: true
        });
        return;
      }

      await interaction.guild.members.ban(targetUser.id, { reason });
      await interaction.reply(`🔨 تم حظر **${targetUser.tag}** من السيرفر.\n📝 السبب: **${reason}**`);
    }
  } catch (err) {
    console.error('❌ خطأ أثناء تنفيذ الأمر:', err);
    if (interaction.replied || interaction.deferred) {
      await interaction.followUp({ content: '❌ حدث خطأ أثناء تنفيذ الأمر.', ephemeral: true }).catch(() => {});
    } else {
      await interaction.reply({ content: '❌ حدث خطأ أثناء تنفيذ الأمر.', ephemeral: true }).catch(() => {});
    }
  }
});

client.on(Events.GuildMemberAdd, async (member) => {
  if (!WELCOME_CHANNEL_ID) return;
  const channel = member.guild.channels.cache.get(WELCOME_CHANNEL_ID);
  if (!channel || !channel.isTextBased()) return;

  const embed = new EmbedBuilder()
    .setColor(0x5865f2)
    .setTitle('أهلاً بك في السيرفر 👋')
    .setDescription(`مرحباً **${member.user.username}**، نورت السيرفر!`)
    .setThumbnail(member.user.displayAvatarURL())
    .setTimestamp();

  await channel.send({ embeds: [embed] });
});

client.login(TOKEN);
