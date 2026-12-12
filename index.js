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
    .setName('ping')
    .setDescription('فحص سرعة استجابة البوت'),

  new SlashCommandBuilder()
    .setName('help')
    .setDescription('عرض قائمة أوامر البوت'),

  new SlashCommandBuilder()
    .setName('server')
    .setDescription('عرض معلومات السيرفر الحالي'),

  new SlashCommandBuilder()
    .setName('user')
    .setDescription('عرض معلومات حسابك في ديسكورد'),

  new SlashCommandBuilder()
    .setName('say')
    .setDescription('إرسال رسالة عبر البوت')
    .addStringOption((opt) =>
      opt
        .setName('message')
        .setDescription('النص الذي تريد أن يكتبه البوت')
        .setRequired(true)
    ),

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
    .setDefaultMemberPermissions(PermissionFlagsBits.ManageMessages)
].map((cmd) => cmd.toJSON());

client.once(Events.ClientReady, async (readyClient) => {
  console.log(`✅ البوت شغال الآن باسم: ${readyClient.user.tag}`);

  try {
    const rest = new REST({ version: '10' }).setToken(TOKEN);
    await rest.put(
      Routes.applicationCommands(readyClient.user.id),
      { body: commands }
    );
    console.log('✅ تم تسجيل أوامر Slash بنجاح.');
  } catch (err) {
    console.error('❌ فشل تسجيل أوامر Slash:', err.message);
  }
});

client.on(Events.InteractionCreate, async (interaction) => {
  if (!interaction.isChatInputCommand()) return;

  try {
    if (interaction.commandName === 'ping') {
      const sent = await interaction.reply({
        content: '🏓 جاري قياس السرعة...',
        withResponse: true
      });
      const sentMsg = sent.resource?.message;
      const roundtrip = sentMsg
        ? sentMsg.createdTimestamp - interaction.createdTimestamp
        : Math.round(client.ws.ping);

      await interaction.editReply(
        `🏓 بونغ!\n⏱️ سرعة الاستجابة: **${roundtrip}ms**\n📡 نبض البوابة (API): **${Math.round(client.ws.ping)}ms**`
      );
      return;
    }

    if (interaction.commandName === 'help') {
      const embed = new EmbedBuilder()
        .setColor(0x5865f2)
        .setTitle('📜 قائمة أوامر البوت')
        .setDescription(
          [
            '`/ping` — فحص سرعة استجابة البوت',
            '`/help` — عرض قائمة الأوامر',
            '`/server` — معلومات السيرفر الحالي',
            '`/user` — معلومات حسابك',
            '`/say` — إرسال رسالة عبر البوت',
            '`/clear` — مسح عدد من الرسائل (من 1 إلى 100)'
          ].join('\n')
        );
      await interaction.reply({ embeds: [embed] });
      return;
    }

    if (interaction.commandName === 'server') {
      if (!interaction.guild) {
        await interaction.reply({ content: 'هذا الأمر يعمل داخل السيرفرات فقط.', ephemeral: true });
        return;
      }
      const guild = interaction.guild;
      const embed = new EmbedBuilder()
        .setColor(0x5865f2)
        .setTitle(`🏰 ${guild.name}`)
        .setThumbnail(guild.iconURL())
        .addFields(
          { name: '🆔 معرف السيرفر', value: guild.id, inline: true },
          { name: '👥 عدد الأعضاء', value: `${guild.memberCount}`, inline: true }
        );
      await interaction.reply({ embeds: [embed] });
      return;
    }

    if (interaction.commandName === 'user') {
      const user = interaction.user;
      const embed = new EmbedBuilder()
        .setColor(0x5865f2)
        .setTitle(`👤 ${user.username}`)
        .setThumbnail(user.displayAvatarURL())
        .addFields(
          { name: '🆔 معرف الحساب', value: user.id, inline: true },
          { name: '📅 تاريخ إنشاء الحساب', value: `<t:${Math.floor(user.createdTimestamp / 1000)}:R>`, inline: true }
        );
      await interaction.reply({ embeds: [embed] });
      return;
    }

    if (interaction.commandName === 'say') {
      const text = interaction.options.getString('message', true);
      await interaction.reply({ content: '✅ تم إرسال الرسالة.', ephemeral: true });
      if (interaction.channel && interaction.channel.isTextBased()) {
        await interaction.channel.send(text);
      }
      return;
    }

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
