require('dotenv').config();
const express = require('express');
const {
  Client,
  GatewayIntentBits,
  Events,
  SlashCommandBuilder,
  REST,
  Routes,
  EmbedBuilder,
  ActionRowBuilder,
  ButtonBuilder,
  ButtonStyle,
  ChannelType,
  PermissionFlagsBits,
} = require('discord.js');

const app = express();
const PORT = process.env.PORT || 3000;
const TOKEN = process.env.DISCORD_TOKEN;

if (!TOKEN) {
  console.error('❌ DISCORD_TOKEN غير موجود في متغيرات البيئة.');
  process.exit(1);
}

app.use(express.json());

const client = new Client({
  intents: [
    GatewayIntentBits.Guilds,
    GatewayIntentBits.GuildMembers,
    GatewayIntentBits.GuildMessages,
  ],
});

const botSettings = {
  ticketChannelId: '',
  ticketSupportRoleId: '',
  ticketPanelTitle: '🎫 نظام التذاكر',
  ticketPanelDesc: 'اضغط على الزر بالأسفل لفتح تذكرة خاصة والتواصل مع الإدارة.',
  ticketWelcomeMsg: 'أهلاً بك {user}، اكتب مشكلتك هنا وسيتم الرد عليك.',
  feedbackEnabled: true,
  feedbackChannelId: '',
  sayRequireAdminApproval: true,
  sayDefaultChannelId: '',
  broadcastDefaultChannelId: '',
  broadcastIncludeDms: false,
};

const pendingSayRequests = new Map();

function escapeHtml(str) {
  return String(str || '')
    .replace(/&/g, '&amp;')
    .replace(/</g, '&lt;')
    .replace(/>/g, '&gt;')
    .replace(/"/g, '&quot;');
}

function sleep(ms) {
  return new Promise((resolve) => setTimeout(resolve, ms));
}

function getGuildTextChannels() {
  const list = [];
  for (const guild of client.guilds.cache.values()) {
    for (const ch of guild.channels.cache.values()) {
      if (ch.type === ChannelType.GuildText) {
        list.push({
          id: ch.id,
          name: ch.name,
          guildName: guild.name,
        });
      }
    }
  }
  return list;
}

function getGuildRoles() {
  const list = [];
  for (const guild of client.guilds.cache.values()) {
    for (const role of guild.roles.cache.values()) {
      if (!role.managed && role.id !== guild.id) {
        list.push({
          id: role.id,
          name: role.name,
          guildName: guild.name,
        });
      }
    }
  }
  return list;
}

async function runBroadcast(guild, messageText, targetChannel) {
  let channelSent = false;
  let dmSentCount = 0;
  let dmFailedCount = 0;

  const broadcastEmbed = new EmbedBuilder()
    .setTitle('📢 برودكاست')
    .setDescription(messageText)
    .setColor(0x5865f2)
    .setTimestamp();

  if (targetChannel && targetChannel.isTextBased()) {
    await targetChannel.send({
      content: '@everyone',
      embeds: [broadcastEmbed],
      allowedMentions: { parse: ['everyone'] },
    });
    channelSent = true;
  }

  if (botSettings.broadcastIncludeDms && guild) {
    const members = await guild.members.fetch().catch(() => null);
    if (members) {
      for (const member of members.values()) {
        if (member.user.bot) continue;
        try {
          await member.send({ embeds: [broadcastEmbed] });
          dmSentCount += 1;
        } catch {
          dmFailedCount += 1;
        }
        await sleep(350);
      }
    }
  }

  return { channelSent, dmSentCount, dmFailedCount };
}

const commands = [
  new SlashCommandBuilder()
    .setName('ban')
    .setDescription('حظر عضو من السيرفر')
    .addUserOption((o) =>
      o.setName('user').setDescription('العضو المطلوب حظره').setRequired(true)
    )
    .addStringOption((o) =>
      o.setName('reason').setDescription('سبب الحظر').setRequired(false)
    )
    .setDefaultMemberPermissions(PermissionFlagsBits.BanMembers)
    .toJSON(),

  new SlashCommandBuilder()
    .setName('kick')
    .setDescription('طرد عضو من السيرفر')
    .addUserOption((o) =>
      o.setName('user').setDescription('العضو المطلوب طرده').setRequired(true)
    )
    .addStringOption((o) =>
      o.setName('reason').setDescription('سبب الطرد').setRequired(false)
    )
    .setDefaultMemberPermissions(PermissionFlagsBits.KickMembers)
    .toJSON(),

  new SlashCommandBuilder()
    .setName('timeout')
    .setDescription('إعطاء تايم أوت (إسكات مؤقت) لعضو')
    .addUserOption((o) =>
      o.setName('user').setDescription('العضو').setRequired(true)
    )
    .addIntegerOption((o) =>
      o
        .setName('minutes')
        .setDescription('المدة بالدقائق (1 إلى 40320)')
        .setMinValue(1)
        .setMaxValue(40320)
        .setRequired(true)
    )
    .addStringOption((o) =>
      o.setName('reason').setDescription('السبب').setRequired(false)
    )
    .setDefaultMemberPermissions(PermissionFlagsBits.ModerateMembers)
    .toJSON(),

  new SlashCommandBuilder()
    .setName('clear')
    .setDescription('حذف عدد من الرسائل في الروم الحالي')
    .addIntegerOption((o) =>
      o
        .setName('amount')
        .setDescription('عدد الرسائل (1 إلى 100)')
        .setMinValue(1)
        .setMaxValue(100)
        .setRequired(true)
    )
    .setDefaultMemberPermissions(PermissionFlagsBits.ManageMessages)
    .toJSON(),

  new SlashCommandBuilder()
    .setName('ticket')
    .setDescription('إرسال بانل نظام التذاكر')
    .addChannelOption((o) =>
      o
        .setName('channel')
        .setDescription('الروم الذي سيُرسل فيه البانل (اختياري)')
        .addChannelTypes(ChannelType.GuildText)
        .setRequired(false)
    )
    .setDefaultMemberPermissions(PermissionFlagsBits.ManageChannels)
    .toJSON(),

  new SlashCommandBuilder()
    .setName('feedback')
    .setDescription('إرسال رأيك أو تقييمك (فيدباك)')
    .addIntegerOption((o) =>
      o
        .setName('rating')
        .setDescription('التقييم من 1 إلى 5 نجوم')
        .setMinValue(1)
        .setMaxValue(5)
        .setRequired(true)
    )
    .addStringOption((o) =>
      o.setName('message').setDescription('نص الفيدباك').setRequired(true)
    )
    .addChannelOption((o) =>
      o
        .setName('channel')
        .setDescription('روم الفيدباك (اختياري)')
        .addChannelTypes(ChannelType.GuildText)
        .setRequired(false)
    )
    .toJSON(),

  new SlashCommandBuilder()
    .setName('say')
    .setDescription('طلب إرسال رسالة عبر البوت (تحتاج موافقة Administrator)')
    .addStringOption((o) =>
      o.setName('message').setDescription('الرسالة المراد إرسالها').setRequired(true)
    )
    .addChannelOption((o) =>
      o
        .setName('channel')
        .setDescription('الروم المستهدف (اختياري)')
        .addChannelTypes(ChannelType.GuildText)
        .setRequired(false)
    )
    .toJSON(),

  new SlashCommandBuilder()
    .setName('broadcast')
    .setDescription('إرسال برودكاست للكل (لـ Administrator فقط)')
    .addStringOption((o) =>
      o.setName('message').setDescription('نص البرودكاست').setRequired(true)
    )
    .addChannelOption((o) =>
      o
        .setName('channel')
        .setDescription('روم البرودكاست (اختياري)')
        .addChannelTypes(ChannelType.GuildText)
        .setRequired(false)
    )
    .setDefaultMemberPermissions(PermissionFlagsBits.Administrator)
    .toJSON(),
];

client.once(Events.ClientReady, async (c) => {
  console.log(`✅ Bot ready as ${c.user.tag}`);
  try {
    const rest = new REST({ version: '10' }).setToken(TOKEN);
    await rest.put(Routes.applicationCommands(c.user.id), { body: commands });
    console.log('✅ Slash commands registered.');
  } catch (err) {
    console.error('❌ Failed to register slash commands:', err);
  }
});

client.on(Events.InteractionCreate, async (interaction) => {
  try {
    if (!interaction.guild) return;

    if (interaction.isChatInputCommand()) {
      const { commandName } = interaction;

      if (commandName === 'ban') {
        const targetMember = interaction.options.getMember('user');
        const reason = interaction.options.getString('reason') || 'لم يُذكر سبب';

        if (!targetMember) {
          return interaction.reply({ content: '❌ لم يتم العثور على العضو.', ephemeral: true });
        }
        if (!targetMember.bannable) {
          return interaction.reply({ content: '❌ لا أملك صلاحية حظر هذا العضو.', ephemeral: true });
        }

        await targetMember.ban({ reason });
        return interaction.reply({
          content: `✅ تم حظر **${targetMember.user.tag}** | السبب: ${reason}`,
        });
      }

      if (commandName === 'kick') {
        const targetMember = interaction.options.getMember('user');
        const reason = interaction.options.getString('reason') || 'لم يُذكر سبب';

        if (!targetMember) {
          return interaction.reply({ content: '❌ لم يتم العثور على العضو.', ephemeral: true });
        }
        if (!targetMember.kickable) {
          return interaction.reply({ content: '❌ لا أملك صلاحية طرد هذا العضو.', ephemeral: true });
        }

        await targetMember.kick(reason);
        return interaction.reply({
          content: `✅ تم طرد **${targetMember.user.tag}** | السبب: ${reason}`,
        });
      }

      if (commandName === 'timeout') {
        const targetMember = interaction.options.getMember('user');
        const minutes = interaction.options.getInteger('minutes', true);
        const reason = interaction.options.getString('reason') || 'لم يُذكر سبب';

        if (!targetMember) {
          return interaction.reply({ content: '❌ لم يتم العثور على العضو.', ephemeral: true });
        }
        if (!targetMember.moderatable) {
          return interaction.reply({
            content: '❌ لا أملك صلاحية إعطاء تايم أوت لهذا العضو.',
            ephemeral: true,
          });
        }

        await targetMember.timeout(minutes * 60 * 1000, reason);
        return interaction.reply({
          content: `✅ تم إعطاء تايم أوت لـ **${targetMember.user.tag}** لمدة **${minutes}** دقيقة | السبب: ${reason}`,
        });
      }

      if (commandName === 'clear') {
        const amount = interaction.options.getInteger('amount', true);
        if (!interaction.channel || !interaction.channel.isTextBased() || !interaction.channel.bulkDelete) {
          return interaction.reply({ content: '❌ لا يمكن حذف الرسائل هنا.', ephemeral: true });
        }

        const deleted = await interaction.channel.bulkDelete(amount, true);
        return interaction.reply({
          content: `🧹 تم حذف **${deleted.size}** رسالة.`,
          ephemeral: true,
        });
      }

      if (commandName === 'ticket') {
        const optionCh = interaction.options.getChannel('channel');
        const configuredCh = botSettings.ticketChannelId
          ? await interaction.guild.channels.fetch(botSettings.ticketChannelId).catch(() => null)
          : null;
        const targetChannel = optionCh || configuredCh || interaction.channel;

        if (!targetChannel || !targetChannel.isTextBased()) {
          return interaction.reply({ content: '❌ روم غير صالح.', ephemeral: true });
        }

        const panelEmbed = new EmbedBuilder()
          .setTitle(botSettings.ticketPanelTitle || '🎫 نظام التذاكر')
          .setDescription(
            botSettings.ticketPanelDesc || 'اضغط على الزر بالأسفل لفتح تذكرة خاصة والتواصل مع الإدارة.'
          )
          .setColor(0x5865f2);

        const panelRow = new ActionRowBuilder().addComponents(
          new ButtonBuilder()
            .setCustomId('open_ticket')
            .setLabel('فتح تذكرة')
            .setStyle(ButtonStyle.Primary)
        );

        await targetChannel.send({ embeds: [panelEmbed], components: [panelRow] });
        return interaction.reply({
          content: `✅ تم إرسال بانل التذاكر في ${targetChannel.toString()}.`,
          ephemeral: true,
        });
      }

      if (commandName === 'feedback') {
        if (!botSettings.feedbackEnabled) {
          return interaction.reply({
            content: '⚠️ نظام الفيدباك معطّل حالياً من لوحة التحكم.',
            ephemeral: true,
          });
        }

        const rating = interaction.options.getInteger('rating', true);
        const message = interaction.options.getString('message', true);
        const explicitChannel = interaction.options.getChannel('channel');
        const configuredChannel = botSettings.feedbackChannelId
          ? await interaction.guild.channels.fetch(botSettings.feedbackChannelId).catch(() => null)
          : null;
        const fallbackChannel = interaction.guild.channels.cache.find(
          (ch) => ch.type === ChannelType.GuildText && ch.name.toLowerCase().includes('feedback')
        );
        const targetChannel = explicitChannel || configuredChannel || fallbackChannel || interaction.channel;

        if (!targetChannel || !targetChannel.isTextBased()) {
          return interaction.reply({ content: '❌ تعذر تحديد روم الفيدباك.', ephemeral: true });
        }

        const stars = '⭐'.repeat(rating) + '☆'.repeat(5 - rating);
        const fbEmbed = new EmbedBuilder()
          .setTitle('💬 فيدباك جديد')
          .addFields(
            { name: 'العضو', value: `${interaction.user.tag} (${interaction.user.toString()})`, inline: true },
            { name: 'التقييم', value: `${stars} (${rating}/5)`, inline: true },
            { name: 'الرسالة', value: message, inline: false }
          )
          .setColor(0xf59e0b)
          .setTimestamp();

        await targetChannel.send({ embeds: [fbEmbed] });
        return interaction.reply({
          content: `✅ تم إرسال الفيدباك بنجاح إلى ${targetChannel.toString()}.`,
          ephemeral: true,
        });
      }

      if (commandName === 'say') {
        const text = interaction.options.getString('message', true);
        const optionCh = interaction.options.getChannel('channel');
        const configuredCh = botSettings.sayDefaultChannelId
          ? await interaction.guild.channels.fetch(botSettings.sayDefaultChannelId).catch(() => null)
          : null;
        const targetChannel = optionCh || configuredCh || interaction.channel;

        if (!targetChannel || !targetChannel.isTextBased()) {
          return interaction.reply({ content: '❌ روم غير صالح.', ephemeral: true });
        }

        if (!botSettings.sayRequireAdminApproval) {
          await targetChannel.send(text);
          return interaction.reply({
            content: `✅ تم إرسال الرسالة إلى ${targetChannel.toString()}.`,
            ephemeral: true,
          });
        }

        const requestId = `${interaction.id}`;
        pendingSayRequests.set(requestId, {
          authorId: interaction.user.id,
          authorTag: interaction.user.tag,
          channelId: targetChannel.id,
          message: text,
        });

        const reviewEmbed = new EmbedBuilder()
          .setTitle('📨 طلب إرسال رسالة عبر البوت')
          .setDescription('بانتظار موافقة أحد أعضاء **Administrator** لإرسال الرسالة.')
          .addFields(
            { name: 'مقدم الطلب', value: `${interaction.user.tag} (<@${interaction.user.id}>)`, inline: true },
            { name: 'الروم المستهدف', value: `<#${targetChannel.id}>`, inline: true },
            { name: 'محتوى الرسالة', value: text, inline: false }
          )
          .setColor(0x3b82f6)
          .setTimestamp();

        const approvalRow = new ActionRowBuilder().addComponents(
          new ButtonBuilder()
            .setCustomId(`say_approve:${requestId}`)
            .setLabel('موافقة وإرسال')
            .setStyle(ButtonStyle.Success),
          new ButtonBuilder()
            .setCustomId(`say_reject:${requestId}`)
            .setLabel('رفض')
            .setStyle(ButtonStyle.Danger)
        );

        return interaction.reply({
          embeds: [reviewEmbed],
          components: [approvalRow],
        });
      }

      if (commandName === 'broadcast') {
        const memberPerms = interaction.memberPermissions;
        if (!memberPerms || !memberPerms.has(PermissionFlagsBits.Administrator)) {
          return interaction.reply({
            content: '❌ هذا الأمر متاح لأعضاء صلاحية **Administrator** فقط.',
            ephemeral: true,
          });
        }

        await interaction.deferReply({ ephemeral: true });

        const text = interaction.options.getString('message', true);
        const optionCh = interaction.options.getChannel('channel');
        const configuredCh = botSettings.broadcastDefaultChannelId
          ? await interaction.guild.channels.fetch(botSettings.broadcastDefaultChannelId).catch(() => null)
          : null;
        const targetChannel = optionCh || configuredCh || interaction.channel;

        const result = await runBroadcast(interaction.guild, text, targetChannel);

        return interaction.editReply({
          content: `✅ تم إرسال البرودكاست.${
            result.channelSent && targetChannel ? ` الروم: ${targetChannel.toString()}.` : ''
          }${
            botSettings.broadcastIncludeDms
              ? ` الخاص (DM): تم الإرسال لـ ${result.dmSentCount} (فشل: ${result.dmFailedCount}).`
              : ''
          }`,
        });
      }
    }

    if (interaction.isButton()) {
      if (interaction.customId === 'open_ticket') {
        const existingChannel = interaction.guild.channels.cache.find(
          (ch) => ch.name === `ticket-${interaction.user.id}`
        );

        if (existingChannel) {
          return interaction.reply({
            content: `❌ لديك تذكرة مفتوحة بالفعل: ${existingChannel.toString()}`,
            ephemeral: true,
          });
        }

        const overwrites = [
          {
            id: interaction.guild.roles.everyone.id,
            deny: [PermissionFlagsBits.ViewChannel],
          },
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
            ],
          },
        ];

        if (botSettings.ticketSupportRoleId) {
          overwrites.push({
            id: botSettings.ticketSupportRoleId,
            allow: [
              PermissionFlagsBits.ViewChannel,
              PermissionFlagsBits.SendMessages,
              PermissionFlagsBits.ReadMessageHistory,
            ],
          });
        }

        const ticketChannel = await interaction.guild.channels.create({
          name: `ticket-${interaction.user.id}`,
          type: ChannelType.GuildText,
          permissionOverwrites: overwrites,
        });

        const welcomeText = (
          botSettings.ticketWelcomeMsg || 'أهلاً بك {user}، اكتب مشكلتك هنا وسيتم الرد عليك.'
        ).replaceAll('{user}', interaction.user.toString());

        const staffMention = botSettings.ticketSupportRoleId
          ? `<@&${botSettings.ticketSupportRoleId}>`
          : '';

        const welcomeTicketEmbed = new EmbedBuilder()
          .setTitle('🎫 تذكرة جديدة')
          .setDescription(welcomeText)
          .setColor(0x22c55e);

        const closeRow = new ActionRowBuilder().addComponents(
          new ButtonBuilder()
            .setCustomId('close_ticket')
            .setLabel('إغلاق التذكرة')
            .setStyle(ButtonStyle.Danger)
        );

        const mentionContent = [interaction.user.toString(), staffMention].filter(Boolean).join(' ');

        await ticketChannel.send({
          content: mentionContent,
          embeds: [welcomeTicketEmbed],
          components: [closeRow],
          allowedMentions: {
            users: [interaction.user.id],
            roles: botSettings.ticketSupportRoleId ? [botSettings.ticketSupportRoleId] : [],
          },
        });

        return interaction.reply({
          content: `✅ تم إنشاء تذكرتك: ${ticketChannel.toString()}`,
          ephemeral: true,
        });
      }

      if (interaction.customId === 'close_ticket') {
        await interaction.reply({ content: '🔒 سيتم إغلاق التذكرة خلال ثوانٍ...', ephemeral: true });
        setTimeout(() => {
          interaction.channel.delete('Ticket closed').catch(() => {});
        }, 1500);
        return;
      }

      if (interaction.custom
