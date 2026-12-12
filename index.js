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

const client = new Client({
  intents: [
    GatewayIntentBits.Guilds,
    GatewayIntentBits.GuildMembers,
    GatewayIntentBits.GuildMessages,
  ],
});

// تخزين مؤقت لطلبات الإرسال عبر البوت بانتظار موافقة Administrator
const pendingSayRequests = new Map();

const commands = [
  // الإدارة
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

  // التذاكر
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

  // الفيدباك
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

  // الإرسال عبر البوت بموافقة Administrator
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

    // 1) أوامر السلاش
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
        const targetChannel = interaction.options.getChannel('channel') || interaction.channel;
        if (!targetChannel || !targetChannel.isTextBased()) {
          return interaction.reply({ content: '❌ روم غير صالح.', ephemeral: true });
        }

        const panelEmbed = new EmbedBuilder()
          .setTitle('🎫 نظام التذاكر')
          .setDescription('اضغط على الزر بالأسفل لفتح تذكرة خاصة والتواصل مع الإدارة.')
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
        const rating = interaction.options.getInteger('rating', true);
        const message = interaction.options.getString('message', true);
        const explicitChannel = interaction.options.getChannel('channel');
        const fallbackChannel = interaction.guild.channels.cache.find(
          (ch) => ch.type === ChannelType.GuildText && ch.name.toLowerCase().includes('feedback')
        );
        const targetChannel = explicitChannel || fallbackChannel || interaction.channel;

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
        const targetChannel = interaction.options.getChannel('channel') || interaction.channel;

        if (!targetChannel || !targetChannel.isTextBased()) {
          return interaction.reply({ content: '❌ روم غير صالح.', ephemeral: true });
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
    }

    // 2) أزرار التذاكر والموافقة على /say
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

        const ticketChannel = await interaction.guild.channels.create({
          name: `ticket-${interaction.user.id}`,
          type: ChannelType.GuildText,
          permissionOverwrites: [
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
          ],
        });

        const welcomeTicketEmbed = new EmbedBuilder()
          .setTitle('🎫 تذكرة جديدة')
          .setDescription(`أهلاً بك ${interaction.user.toString()}، اكتب مشكلتك هنا وسيتم الرد عليك.`)
          .setColor(0x22c55e);

        const closeRow = new ActionRowBuilder().addComponents(
          new ButtonBuilder()
            .setCustomId('close_ticket')
            .setLabel('إغلاق التذكرة')
            .setStyle(ButtonStyle.Danger)
        );

        await ticketChannel.send({
          content: interaction.user.toString(),
          embeds: [welcomeTicketEmbed],
          components: [closeRow],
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

      if (interaction.customId.startsWith('say_approve:') || interaction.customId.startsWith('say_reject:')) {
        const memberPerms = interaction.memberPermissions;
        if (!memberPerms || !memberPerms.has(PermissionFlagsBits.Administrator)) {
          return interaction.reply({
            content: '❌ هذا الإجراء متاح فقط لأعضاء صلاحية **Administrator**.',
            ephemeral: true,
          });
        }

        const [action, requestId] = interaction.customId.split(':');
        const reqData = pendingSayRequests.get(requestId);

        if (!reqData) {
          return interaction.update({
            content: '⚠️ انتهت صلاحية هذا الطلب أو تم التعامل معه مسبقاً.',
            components: [],
          });
        }

        pendingSayRequests.delete(requestId);

        if (action === 'say_approve') {
          const destChannel = await interaction.guild.channels.fetch(reqData.channelId).catch(() => null);
          if (!destChannel || !destChannel.isTextBased()) {
            return interaction.update({
              content: '❌ تعذر العثور على الروم المستهدف لإرسال الرسالة.',
              components: [],
            });
          }

          await destChannel.send(reqData.message);

          const approvedEmbed = EmbedBuilder.from(interaction.message.embeds[0] || new EmbedBuilder())
            .setColor(0x22c55e)
            .addFields({
              name: 'الحالة',
              value: `✅ تمت الموافقة بواسطة ${interaction.user.tag}`,
              inline: false,
            });

          return interaction.update({
            embeds: [approvedEmbed],
            components: [],
          });
        }

        if (action === 'say_reject') {
          const rejectedEmbed = EmbedBuilder.from(interaction.message.embeds[0] || new EmbedBuilder())
            .setColor(0xef4444)
            .addFields({
              name: 'الحالة',
              value: `❌ تم الرفض بواسطة ${interaction.user.tag}`,
              inline: false,
            });

          return interaction.update({
            embeds: [rejectedEmbed],
            components: [],
          });
        }
      }
    }
  } catch (err) {
    console.error('❌ Interaction error:', err);
    const errorPayload = { content: '❌ حدث خطأ أثناء تنفيذ الطلب.', ephemeral: true };
    if (interaction.replied || interaction.deferred) {
      return interaction.followUp(errorPayload).catch(() => {});
    }
    return interaction.reply(errorPayload).catch(() => {});
  }
});

app.get('/', (req, res) => {
  const status = client.user ? `Online (${client.user.tag})` : 'Starting...';
  res.type('html').send(`<!DOCTYPE html>
<html lang="ar" dir="rtl">
<head>
  <meta charset="UTF-8" />
  <meta name="viewport" content="width=device-width, initial-scale=1.0" />
  <title>Server Bot Status</title>
  <style>
    body { font-family: system-ui, sans-serif; background: #0f1117; color: #f3f4f6; margin: 0; padding: 20px; }
    .box { max-width: 680px; margin: auto; background: #181b24; padding: 18px; border-radius: 12px; border: 1px solid #262b38; }
    h1 { margin-top: 0; font-size: 1.35rem; }
    .st { padding: 10px 12px; background: #11141c; border-radius: 8px; }
  </style>
</head>
<body>
  <div class="box">
    <h1>حالة البوت</h1>
    <div class="st">الحالة: ${status}</div>
  </div>
</body>
</html>`);
});

app.listen(PORT, '0.0.0.0', () => {
  console.log(`🌐 HTTP server running on port ${PORT}`);
});

client.login(TOKEN);
          
