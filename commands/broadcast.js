
const { SlashCommandBuilder, PermissionFlagsBits } = require('discord.js');
const { createEmbed, createErrorEmbed } = require('../utils/embeds');

module.exports = {
  data: new SlashCommandBuilder()
    .setName('broadcast')
    .setDescription('إرسال إعلان أو رسالة عامة إلى قناة محددة')
    .setDefaultMemberPermissions(PermissionFlagsBits.ManageGuild)
    .addStringOption((opt) =>
      opt
        .setName('title')
        .setDescription('عنوان الإعلان')
        .setRequired(true)
        .setMaxLength(256)
    )
    .addStringOption((opt) =>
      opt
        .setName('message')
        .setDescription('نص الرسالة العامة')
        .setRequired(true)
        .setMaxLength(4000)
    )
    .addChannelOption((opt) =>
      opt
        .setName('channel')
        .setDescription('القناة المستهدفة (الافتراضي: القناة الحالية)')
        .setRequired(false)
    )
    .addRoleOption((opt) =>
      opt
        .setName('mention')
        .setDescription('رتبة للمنشن مع الإعلان (اختياري)')
        .setRequired(false)
    ),

  async execute(interaction) {
    if (!interaction.guild) {
      return interaction.reply({
        embeds: [createErrorEmbed('غير متاح', 'هذا الأمر يعمل داخل السيرفرات فقط.')],
        ephemeral: true
      });
    }

    const title = interaction.options.getString('title').trim();
    const message = interaction.options.getString('message').trim();
    const targetChannel = interaction.options.getChannel('channel') || interaction.channel;
    const mentionRole = interaction.options.getRole('mention');

    if (!targetChannel || !targetChannel.isTextBased()) {
      return interaction.reply({
        embeds: [createErrorEmbed('قناة غير صالحة', 'اختر قناة نصية صحيحة لإرسال الإعلان.')],
        ephemeral: true
      });
    }

    const embed = createEmbed(title, message).setFooter({
      text: `بواسطة ${interaction.user.tag} • SOVA`
    });

    try {
      await targetChannel.send({
        content: mentionRole ? `${mentionRole}` : undefined,
        embeds: [embed],
        allowedMentions: mentionRole ? { roles: [mentionRole.id] } : { parse: [] }
      });

      return interaction.reply({
        embeds: [createEmbed('تم الإرسال', `تم نشر الإعلان في ${targetChannel}.`)],
        ephemeral: true
      });
    } catch (error) {
      console.error('فشل تنفيذ أمر broadcast:', error);
      return interaction.reply({
        embeds: [createErrorEmbed('فشل الإرسال', 'تأكد من صلاحيات SOVA في القناة المستهدفة.')],
        ephemeral: true
      });
    }
  }
};
