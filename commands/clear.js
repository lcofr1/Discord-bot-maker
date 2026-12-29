const { SlashCommandBuilder, PermissionFlagsBits } = require('discord.js');
const { createEmbed, createErrorEmbed } = require('../utils/embeds');

module.exports = {
  data: new SlashCommandBuilder()
    .setName('clear')
    .setDescription('حذف عدد من الرسائل في القناة الحالية')
    .setDefaultMemberPermissions(PermissionFlagsBits.ManageMessages)
    .addIntegerOption((opt) =>
      opt
        .setName('amount')
        .setDescription('عدد الرسائل المراد حذفها (1 - 100)')
        .setRequired(true)
        .setMinValue(1)
        .setMaxValue(100)
    )
    .addUserOption((opt) =>
      opt
        .setName('user')
        .setDescription('حذف رسائل عضو محدد فقط (اختياري)')
        .setRequired(false)
    ),

  async execute(interaction) {
    if (!interaction.guild || !interaction.channel?.isTextBased()) {
      return interaction.reply({
        embeds: [createErrorEmbed('غير متاح', 'هذا الأمر يعمل داخل القنوات النصية فقط.')],
        ephemeral: true
      });
    }

    const amount = interaction.options.getInteger('amount');
    const targetUser = interaction.options.getUser('user');

    await interaction.deferReply({ ephemeral: true });

    try {
      const fetched = await interaction.channel.messages.fetch({ limit: 100 });
      let messagesToDelete = fetched.filter(
        (msg) => !msg.pinned && Date.now() - msg.createdTimestamp < 14 * 24 * 60 * 60 * 1000
      );

      if (targetUser) {
        messagesToDelete = messagesToDelete.filter((msg) => msg.author.id === targetUser.id);
      }

      const slice = Array.from(messagesToDelete.values()).slice(0, amount);

      if (slice.length === 0) {
        return interaction.editReply({
          embeds: [
            createErrorEmbed(
              'لا توجد رسائل للحذف',
              'لم يتم العثور على رسائل قابلة للحذف (أحدث من 14 يوماً وغير مثبتة).'
            )
          ]
        });
      }

      const deleted = await interaction.channel.bulkDelete(slice, true);

      const details = targetUser
        ? `تم حذف **${deleted.size}** رسالة من ${targetUser}.`
        : `تم حذف **${deleted.size}** رسالة من القناة.`;

      return interaction.editReply({
        embeds: [createEmbed('تم التنظيف', details)]
      });
    } catch (error) {
      console.error('فشل أمر clear:', error);
      return interaction.editReply({
        embeds: [createErrorEmbed('فشل الحذف', 'تأكد من صلاحية Manage Messages لـ SOVA.')]
      });
    }
  }
};
