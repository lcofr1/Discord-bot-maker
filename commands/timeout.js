const { SlashCommandBuilder, PermissionFlagsBits } = require('discord.js');
const { createEmbed, createErrorEmbed } = require('../utils/embeds');
const { canModerate } = require('../utils/permissions');

module.exports = {
  data: new SlashCommandBuilder()
    .setName('timeout')
    .setDescription('إسكات عضو مؤقتاً أو إزالة الإسكات عنه')
    .setDefaultMemberPermissions(PermissionFlagsBits.ModerateMembers)
    .addUserOption((opt) =>
      opt.setName('user').setDescription('العضو').setRequired(true)
    )
    .addIntegerOption((opt) =>
      opt
        .setName('minutes')
        .setDescription('مدة الإسكات بالدقائق (0 لإزالة الإسكات، بحد أقصى 40320)')
        .setRequired(true)
        .setMinValue(0)
        .setMaxValue(40320)
    )
    .addStringOption((opt) =>
      opt
        .setName('reason')
        .setDescription('السبب (اختياري)')
        .setRequired(false)
    ),

  async execute(interaction) {
    if (!interaction.guild) {
      return interaction.reply({
        embeds: [createErrorEmbed('غير متاح', 'هذا الأمر يعمل داخل السيرفرات فقط.')],
        ephemeral: true
      });
    }

    const targetUser = interaction.options.getUser('user');
    const minutes = interaction.options.getInteger('minutes');
    const reason = interaction.options.getString('reason')?.trim() || 'لم يُذكر سبب';

    const targetMember = await interaction.guild.members
      .fetch(targetUser.id)
      .catch(() => null);

    if (!targetMember) {
      return interaction.reply({
        embeds: [createErrorEmbed('غير موجود', 'تعذر العثور على هذا العضو في السيرفر.')],
        ephemeral: true
      });
    }

    if (!canModerate(interaction.member, targetMember)) {
      return interaction.reply({
        embeds: [createErrorEmbed('صلاحيات غير كافية', 'لا يمكنك إسكات هذا العضو.')],
        ephemeral: true
      });
    }

    if (!targetMember.moderatable) {
      return interaction.reply({
        embeds: [createErrorEmbed('تعذر التنفيذ', 'تأكد من أن رتبة SOVA أعلى من رتبة العضو.')],
        ephemeral: true
      });
    }

    try {
      const durationMs = minutes === 0 ? null : minutes * 60 * 1000;
      await targetMember.timeout(durationMs, reason);

      if (minutes === 0) {
        return interaction.reply({
          embeds: [
            createEmbed(
              'تم فك الإسكات',
              `**العضو:** ${targetUser}\n**السبب:** ${reason}`
            )
          ]
        });
      }

      const until = Math.floor((Date.now() + durationMs) / 1000);

      return interaction.reply({
        embeds: [
          createEmbed(
            'تم الإسكات المؤقت',
            [
              `**العضو:** ${targetUser}`,
              `**المدة:** ${minutes} دقيقة (ينتهي <t:${until}:R>)`,
              `**السبب:** ${reason}`
            ].join('\n')
          )
        ]
      });
    } catch (error) {
      console.error('فشل أمر timeout:', error);
      return interaction.reply({
        embeds: [createErrorEmbed('فشل التنفيذ', 'حدث خطأ أثناء تطبيق الإسكات.')],
        ephemeral: true
      });
    }
  }
};
