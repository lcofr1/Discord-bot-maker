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
