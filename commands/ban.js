const { SlashCommandBuilder, PermissionFlagsBits } = require('discord.js');
const { createEmbed, createErrorEmbed } = require('../utils/embeds');
const { canModerate } = require('../utils/permissions');

module.exports = {
  data: new SlashCommandBuilder()
    .setName('ban')
    .setDescription('حظر عضو من السيرفر')
    .setDefaultMemberPermissions(PermissionFlagsBits.BanMembers)
    .addUserOption((opt) =>
      opt.setName('user').setDescription('العضو المراد حظره').setRequired(true)
    )
    .addStringOption((opt) =>
      opt
        .setName('reason')
        .setDescription('سبب الحظر (اختياري)')
        .setRequired(false)
    )
    .addIntegerOption((opt) =>
      opt
        .setName('delete_hours')
        .setDescription('حذف رسائل العضو خلال آخر عدد من الساعات (0 - 168)')
        .setRequired(false)
        .setMinValue(0)
        .setMaxValue(168)
    ),

  async execute(interaction) {
    if (!interaction.guild) {
      return interaction.reply({
        embeds: [createErrorEmbed('غير متاح', 'هذا الأمر يعمل داخل السيرفرات فقط.')],
        ephemeral: true
      });
    }

    const targetUser = interaction.options.getUser('user');
    const reason = interaction.options.getString('reason')?.trim() || 'لم يُذكر سبب';
    const deleteHours = interaction.options.getInteger('delete_hours') || 0;

    if (targetUser.id === interaction.user.id) {
      return interaction.reply({
        embeds: [createErrorEmbed('غير مسموح', 'لا يمكنك حظر نفسك.')],
        ephemeral: true
      });
    }

    const targetMember = await interaction.guild.members
      .fetch(targetUser.id)
      .catch(() => null);

    if (targetMember) {
      if (!canModerate(interaction.member, targetMember)) {
        return interaction.reply({
          embeds: [createErrorEmbed('صلاحيات غير كافية', 'لا يمكنك حظر هذا العضو.')],
          ephemeral: true
        });
      }

      if (!targetMember.bannable) {
        return interaction.reply({
          embeds: [createErrorEmbed('تعذر التنفيذ', 'تأكد من أن رتبة SOVA أعلى من رتبة العضو.')],
          ephemeral: true
        });
      }
    }

    try {
      await interaction.guild.members.ban(targetUser.id, {
        reason: `بواسطة ${interaction.user.tag} — ${reason}`,
        deleteMessageSeconds: deleteHours * 3600
      });

      return interaction.reply({
        embeds: [
          createEmbed(
            '🔨 تم حظر العضو',
            [
              `**العضو:** ${targetUser} (\`${targetUser.id}\`)`,
              `**السبب:** ${reason}`,
              deleteHours > 0 ? `**حذف الرسائل:** آخر ${deleteHours} ساعة` : null
            ]
              .filter(Boolean)
              .join('\n')
          )
        ]
      });
    } catch (error) {
      console.error('فشل أمر ban:', error);
      return interaction.reply({
        embeds: [createErrorEmbed('فشل الحظر', 'تأكد من صلاحية Ban Members لـ SOVA.')],
        ephemeral: true
      });
    }
  }
};
