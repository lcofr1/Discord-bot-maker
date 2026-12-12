require('dotenv').config();
const {
  Client,
  GatewayIntentBits,
  Events,
  REST,
  Routes,
  SlashCommandBuilder,
  PermissionFlagsBits,
  EmbedBuilder,
  AttachmentBuilder
} = require('discord.js');

const TOKEN = process.env.DISCORD_TOKEN || 'PUT_YOUR_BOT_TOKEN_HERE';
const WELCOME_CHANNEL_ID = process.env.WELCOME_CHANNEL_ID || '';

const client = new Client({
  intents: [
    GatewayIntentBits.Guilds,
    GatewayIntentBits.GuildMembers
  ]
});

function buildGeneratedBotFiles(botName, includeModeration, includeWelcome) {
  const safeName = (botName || 'MyDiscordBot').trim() || 'MyDiscordBot';
  const intentsList = ['GatewayIntentBits.Guilds'];
  if (includeWelcome) {
    intentsList.push('GatewayIntentBits.GuildMembers');
  }

  const slashBuilders = [];
  const handlers = [];

  if (includeModeration) {
    slashBuilders.push(
`  new SlashCommandBuilder()
    .setName('clear')
    .setDescription('مسح عدد من الرسائل من الروم الحالي')
    .addIntegerOption((opt) =>
      opt.setName('amount').setDescription('عدد الرسائل (من 1 إلى 100)').setMinValue(1).setMaxValue(100).setRequired(true)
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
    .addUserOption((opt) => opt.setName('user').setDescription('العضو').setRequired(true))
    .addIntegerOption((opt) => opt.setName('minutes').setDescription('المدة بالدقائق (1 إلى 40320)').setMinValue(1).setMaxValue(40320).setRequired(true))
    .addStringOption((opt) => opt.setName('reason').setDescription('السبب').setRequired(false))
    .setDefaultMemberPermissions(PermissionFlagsBits.ModerateMembers),

  new SlashCommandBuilder()
    .setName('kick')
    .setDescription('طرد عضو من السيرفر')
    .addUserOption((opt) => opt.setName('user').setDescription('العضو').setRequired(true))
    .addStringOption((opt) => opt.setName('reason').setDescription('السبب').setRequired(false))
    .setDefaultMemberPermissions(PermissionFlagsBits.KickMembers),

  new SlashCommandBuilder()
    .setName('ban')
    .setDescription('حظر عضو من السيرفر')
    .addUserOption((opt) => opt.setName('user').setDescription('العضو').setRequired(true))
    .addStringOption((opt) => opt.setName('reason').setDescription('السبب').setRequired(false))
    .setDefaultMemberPermissions(PermissionFlagsBits.BanMembers)`
    );

    handlers.push(
`    if (interaction.commandName === 'clear') {
      const amount = interaction.options.getInteger('amount', true);
      if (!interaction.channel || !interaction.channel.isTextBased() || !('bulkDelete' in interaction.channel)) {
        await interaction.reply({ content: 'لا يمكن مسح الرسائل في هذا الروم.', ephemeral: true });
        return;
      }
      const deleted = await interaction.channel.bulkDelete(amount, true);
      await interaction.reply({ content: '🧹 تم مسح ' + deleted.size + ' رسالة بنجاح.', ephemeral: true });
      return;
    }

    if (interaction.commandName === 'lock') {
      if (!interaction.guild || !interaction.channel || !('permissionOverwrites' in interaction.channel)) {
        await interaction.reply({ content: 'لا يمكن قفل هذا الروم.', ephemeral: true });
        return;
      }
      await interaction.channel.permissionOverwrites.edit(interaction.guild.roles.everyone, { SendMessages: false });
      await interaction.reply('🔒 تم قفل الروم بنجاح.');
      return;
    }

    if (interaction.commandName === 'unlock') {
      if (!interaction.guild || !interaction.channel || !('permissionOverwrites' in interaction.channel)) {
        await interaction.reply({ content: 'لا يمكن فتح هذا الروم.', ephemeral: true });
        return;
      }
      await interaction.channel.permissionOverwrites.edit(interaction.guild.roles.everyone, { SendMessages: null });
      await interaction.reply('🔓 تم فتح الروم بنجاح.');
      return;
    }

    if (interaction.commandName === 'timeout') {
      if (!interaction.guild) return;
      const targetUser = interaction.options.getUser('user', true);
      const minutes = interaction.options.getInteger('minutes', true);
      const reason = interaction.options.getString('reason') || 'لم يتم تحديد سبب';
      const member = await interaction.guild.members.fetch(targetUser.id).catch(() => null);
      if (!member || !member.moderatable) {
        await interaction.reply({ content: 'تعذر إعطاء تايم أوت لهذا العضو (تحقق من الصلاحيات والرتب).', ephemeral: true });
        return;
      }
      await member.timeout(minutes * 60 * 1000, reason);
      await interaction.reply('⏳ تم إعطاء ' + targetUser.tag + ' تايم أوت لمدة ' + minutes + ' دقيقة.\\n📝 السبب: ' + reason);
      return;
    }

    if (interaction.commandName === 'kick') {
      if (!interaction.guild) return;
      const targetUser = interaction.options.getUser('user', true);
      const reason = interaction.options.getString('reason') || 'لم يتم تحديد سبب';
      const member = await interaction.guild.members.fetch(targetUser.id).catch(() => null);
      if (!member || !member.kickable) {
        await interaction.reply({ content: 'تعذر طرد هذا العضو (تحقق من الصلاحيات والرتب).', ephemeral: true });
        return;
      }
      await member.kick(reason);
      await interaction.reply('👢 تم طرد ' + targetUser.tag + ' من السيرفر.\\n📝 السبب: ' + reason);
      return;
    }

    if (interaction.commandName === 'ban') {
      if (!interaction.guild) return;
      const targetUser = interaction.options.getUser('user', true);
      const reason = interaction.options.getString('reason') || 'لم يتم تحديد سبب';
      const member = await interaction.guild.members.fetch(targetUser.id).catch(() => null);
      if (member && !member.bannable) {
        await interaction.reply({ content: 'تعذر حظر هذا العضو (تحقق من الصلاحيات والرتب).', ephemeral: true });
        return;
      }
      await interaction.guild.members.ban(targetUser.id, { reason });
      await interaction.reply('🔨 تم حظر ' + targetUser.tag + ' من السيرفر.\\n📝 السبب: ' + reason);
      return;
    }`
    );
  }

  const welcomeBlock = includeWelcome
    ? `
client.on(Events.GuildMemberAdd, async (member) => {
  if (!WELCOME_CHANNEL_ID) return;
  const channel = member.guild.channels.cache.get(WELCOME_CHANNEL_ID);
  if (!channel || !channel.isTextBased()) return;

  const embed = new EmbedBuilder()
    .setColor(0x5865f2)
    .setTitle('أهلاً بك في ${safeName.replace(/'/g, '')} 👋')
    .setDescription('مرحباً ' + member.user.username + '، نورت السيرفر!')
    .setThumbnail(member.user.displayAvatarURL())
    .setTimestamp();

  await channel.send({ embeds: [embed] });
});`
    : '';

  const generatedIndexJs =
`require('dotenv').config();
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
    ${intentsList.join(',\n    ')}
  ]
});

const commands = [
${slashBuilders.join(',\n')}
].map((cmd) => cmd.toJSON());

client.once(Events.ClientReady, async (readyClient) => {
  console.log('✅ البوت شغال الآن باسم: ' + readyClient.user.tag);
  try {
    const rest = new REST({ version: '10' }).setToken(TOKEN);
    await rest.put(Routes.applicationCommands(readyClient.user.id), { body: commands });
    console.log('✅ تم تسجيل الأوامر بنجاح.');
  } catch (err) {
    console.error('❌ فشل تسجيل الأوامر:', err.message);
  }
});

client.on(Events.InteractionCreate, async (interaction) => {
  if (!interaction.isChatInputCommand()) return;
  try {
${handlers.join('\n')}
  } catch (err) {
    console.error('❌ خطأ أثناء تنفيذ الأمر:', err);
    if (interaction.replied || interaction.deferred) {
      await interaction.followUp({ content: '❌ حدث خطأ أثناء تنفيذ الأمر.', ephemeral: true }).catch(() => {});
    } else {
      await interaction.reply({ content: '❌ حدث خطأ أثناء تنفيذ الأمر.', ephemeral: true }).catch(() => {});
    }
  }
});
${welcomeBlock}

client.login(TOKEN);
`;

  const generatedPackageJson = JSON.stringify(
    {
      name: safeName.toLowerCase().replace(/[^a-z0-9-_]/g, '-') || 'discord-bot',
      version: '1.0.0',
      main: 'index.js',
      scripts: {
        start: 'node index.js'
      },
      dependencies: {
        'discord.js': '^14.16.3',
        dotenv: '^16.4.5'
      }
    },
    null,
    2
  );

  const generatedEnvExample =
    'DISCORD_TOKEN=ضع_توكن_البوت_هنا\nWELCOME_CHANNEL_ID=ضع_ايدي_روم_الترحيب_هنا\n';

  return { generatedIndexJs, generatedPackageJson, generatedEnvExample };
}

const commands = [
  new SlashCommandBuilder()
    .setName('clear')
    .setDescription('مسح عدد من الرسائل من الروم الحالي')
    .addIntegerOption((opt) =>
      opt.setName('amount').setDescription('عدد الرسائل (من 1 إلى 100)').setMinValue(1).setMaxValue(100).setRequired(true)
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
    .addUserOption((opt) => opt.setName('user').setDescription('العضو المراد إعطاؤه تايم أوت').setRequired(true))
    .addIntegerOption((opt) => opt.setName('minutes').setDescription('المدة بالدقائق (من 1 إلى 40320)').setMinValue(1).setMaxValue(40320).setRequired(true))
    .addStringOption((opt) => opt.setName('reason').setDescription('السبب (اختياري)').setRequired(false))
    .setDefaultMemberPermissions(PermissionFlagsBits.ModerateMembers),

  new SlashCommandBuilder()
    .setName('kick')
    .setDescription('طرد عضو من السيرفر')
    .addUserOption((opt) => opt.setName('user').setDescription('العضو المراد طرده').setRequired(true))
    .addStringOption((opt) => opt.setName('reason').setDescription('السبب (اختياري)').setRequired(false))
    .setDefaultMemberPermissions(PermissionFlagsBits.KickMembers),

  new SlashCommandBuilder()
    .setName('ban')
    .setDescription('حظر عضو من السيرفر')
    .addUserOption((opt) => opt.setName('user').setDescription('العضو المراد حظره').setRequired(true))
    .addStringOption((opt) => opt.setName('reason').setDescription('السبب (اختياري)').setRequired(false))
    .setDefaultMemberPermissions(PermissionFlagsBits.BanMembers),

  new SlashCommandBuilder()
    .setName('makebot')
    .setDescription('توليد ملفات بوت ديسكورد جاهزة داخل الشات في ثوانٍ')
    .addStringOption((opt) =>
      opt.setName('name').setDescription('اسم البوت الجديد').setRequired(true)
    )
    .addStringOption((opt) =>
      opt
        .setName('features')
        .setDescription('اختر المزايا المطلوبة للبوت الجديد')
        .setRequired(true)
        .addChoices(
          { name: 'إدارة كاملة + ترحيب', value: 'mod_welcome' },
          { name: 'إدارة كاملة فقط', value: 'mod_only' },
          { name: 'ترحيب فقط', value: 'welcome_only' }
        )
    )
].map((cmd) => cmd.toJSON());

client.once(Events.ClientReady, async (readyClient) => {
  console.log('✅ البوت شغال الآن باسم: ' + readyClient.user.tag);
  try {
    const rest = new REST({ version: '10' }).setToken(TOKEN);
    await rest.put(Routes.applicationCommands(readyClient.user.id), { body: commands });
    console.log('✅ تم تسجيل الأوامر بنجاح.');
  } catch (err) {
    console.error('❌ فشل تسجيل الأوامر:', err.message);
  }
});

client.on(Events.InteractionCreate, async (interaction) => {
  if (!interaction.isChatInputCommand()) return;

  try {
    if (interaction.commandName === 'makebot') {
      const botName = interaction.options.getString('name', true);
      const features = interaction.options.getString('features', true);

      const includeModeration = features === 'mod_welcome' || features === 'mod_only';
      const includeWelcome = features === 'mod_welcome' || features === 'welcome_only';

      const { generatedIndexJs, generatedPackageJson, generatedEnvExample } = buildGeneratedBotFiles(
        botName,
        includeModeration,
        includeWelcome
      );

      const files = [
        new AttachmentBuilder(Buffer.from(generatedIndexJs, 'utf8'), { name: 'index.js' }),
        new AttachmentBuilder(Buffer.from(generatedPackageJson, 'utf8'), { name: 'package.json' }),
        new AttachmentBuilder(Buffer.from(generatedEnvExample, 'utf8'), { name: '.env.example' })
      ];

      await interaction.reply({
        content: '⚡ تم توليد ملفات البوت ' + botName + ' بنجاح! حمّل الملفات الثلاثة (index.js و package.json و .env.example).',
        files
      });
      return;
    }

    if (interaction.commandName === 'clear') {
      const amount = interaction.options.getInteger('amount', true);
      if (!interaction.channel || !interaction.channel.isTextBased() || !('bulkDelete' in interaction.channel)) {
        await interaction.reply({ content: 'لا يمكن مسح الرسائل في هذا الروم.', ephemeral: true });
        return;
      }
      const deleted = await interaction.channel.bulkDelete(amount, true);
      await interaction.reply({ content: '🧹 تم مسح ' + deleted.size + ' رسالة بنجاح.', ephemeral: true });
      return;
    }

    if (interaction.commandName === 'lock') {
      if (!interaction.guild || !interaction.channel || !('permissionOverwrites' in interaction.channel)) {
        await interaction.reply({ content: 'لا يمكن قفل هذا الروم.', ephemeral: true });
        return;
      }
      await interaction.channel.permissionOverwrites.edit(interaction.guild.roles.everyone, { SendMessages: false });
      await interaction.reply('🔒 تم قفل الروم بنجاح.');
      return;
    }

    if (interaction.commandName === 'unlock') {
      if (!interaction.guild || !interaction.channel || !('permissionOverwrites' in interaction.channel)) {
        await interaction.reply({ content: 'لا يمكن فتح هذا الروم.', ephemeral: true });
        return;
      }
      await interaction.channel.permissionOverwrites.edit(interaction.guild.roles.everyone, { SendMessages: null });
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
      await interaction.reply('⏳ تم إعطاء ' + targetUser.tag + ' تايم أوت لمدة ' + minutes + ' دقيقة.\n📝 السبب: ' + reason);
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
      await interaction.reply('👢 تم طرد ' + targetUser.tag + ' من السيرفر.\n📝 السبب: ' + reason);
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
          content: 'لا أ
            tMinValue(1).setMaxValue(40320).setRequired(true))
    .addStringOption((opt) => opt.setName('reason').setDescription('السبب (اختياري)').setRequired(false))
    .setDefaultMemberPermissions(PermissionFlagsBits.ModerateMembers),

  new SlashCommandBuilder()
    .setName('kick')
    .setDescription('طرد عضو من السيرفر')
    .addUserOption((opt) => opt.setName('user').setDescription('العضو المراد طرده').setRequired(true))
    .addStringOption((opt) => opt.setName('reason').setDescription('السبب (اختياري)').setRequired(false))
    .setDefaultMemberPermissions(PermissionFlagsBits.KickMembers),

  new SlashCommandBuilder()
    .setName('ban')
    .setDescription('حظر عضو من السيرفر')
    .addUserOption((opt) => opt.setName('user').setDescription('العضو المراد حظره').setRequired(true))
    .addStringOption((opt) => opt.setName('reason').setDescription('السبب (اختياري)').setRequired(false))
    .setDefaultMemberPermissions(PermissionFlagsBits.BanMembers),

  new SlashCommandBuilder()
    .setName('makebot')
    .setDescription('توليد ملفات بوت ديسكورد جاهزة داخل الشات في ثوانٍ')
    .addStringOption((opt) =>
      opt.setName('name').setDescription('اسم البوت الجديد').setRequired(true)
    )
    .addStringOption((opt) =>
      opt
        .setName('features')
        .setDescription('اختر المزايا المطلوبة للبوت الجديد')
        .setRequired(true)
        .addChoices(
          { name: 'إدارة كاملة + ترحيب', value: 'mod_welcome' },
          { name: 'إدارة كاملة فقط', value: 'mod_only' },
          { name: 'ترحيب فقط', value: 'welcome_only' }
        )
    )
].map((cmd) => cmd.toJSON());

client.once(Events.ClientReady, async (readyClient) => {
  console.log(`✅ البوت شغال الآن باسم: ${readyClient.user.tag}`);
  try {
    const rest = new REST({ version: '10' }).setToken(TOKEN);
    await rest.put(Routes.applicationCommands(readyClient.user.id), { body: commands });
    console.log('✅ تم تسجيل الأوامر بنجاح.');
  } catch (err) {
    console.error('❌ فشل تسجيل الأوامر:', err.message);
  }
});

client.on(Events.InteractionCreate, async (interaction) => {
  if (!interaction.isChatInputCommand()) return;

  try {
    if (interaction.commandName === 'makebot') {
      const botName = interaction.options.getString('name', true);
      const features = interaction.options.getString('features', true);

      const includeModeration = features === 'mod_welcome' || features === 'mod_only';
      const includeWelcome = features === 'mod_welcome' || features === 'welcome_only';

      const { generatedIndexJs, generatedPackageJson, generatedEnvExample } = buildGeneratedBotFiles(
        botName,
        includeModeration,
        includeWelcome
      );

      const files = [
        new AttachmentBuilder(Buffer.from(generatedIndexJs, 'utf8'), { name: 'index.js' }),
        new AttachmentBuilder(Buffer.from(generatedPackageJson, 'utf8'), { name: 'package.json' }),
        new AttachmentBuilder(Buffer.from(generatedEnvExample, 'utf8'), { name: '.env.example' })
      ];

      await interaction.reply({
        content: `⚡ تم توليد ملفات البوت **${botName}** بنجاح! حمّل الملفات الثلاثة مباشرة (`index.js`، `package.json`، `.env.example`) وارفعها على مشروعك.`,
        files
      });
      return;
    }

    if (interaction.commandName === 'clear') {
      const amount = interaction.options.getInteger('amount', true);
      if (!interaction.channel || !interaction.channel.isTextBased() || !('bulkDelete' in interaction.channel)) {
        await interaction.reply({ content: 'لا يمكن مسح الرسائل في هذا الروم.', ephemeral: true });
        return;
      }
      const deleted = await interaction.channel.bulkDelete(amount, true);
      await interaction.reply({ content: `🧹 تم مسح **${deleted.size}** رسالة بنجاح.`, ephemeral: true });
      return;
    }

    if (interaction.commandName === 'lock') {
      if (!interaction.guild || !interaction.channel || !('permissionOverwrites' in interaction.channel)) {
        await interaction.reply({ content: 'لا يمكن قفل هذا الروم.', ephemeral: true });
        return;
      }
      await interaction.channel.permissionOverwrites.edit(interaction.guild.roles.everyone, { SendMessages: false });
      await interaction.reply('🔒 تم قفل الروم بنجاح.');
      return;
    }

    if (interaction.commandName === 'unlock') {
      if (!interaction.guild || !interaction.channel || !('permissionOverwrites' in interaction.channel)) {
        await interaction.reply({ content: 'لا يمكن فتح هذا الروم.', ephemeral: true });
        return;
      }
      await interaction.channel.permissionOverwrites.edit(interaction.guild.roles.everyone, { SendMessages: null });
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
