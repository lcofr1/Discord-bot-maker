const {
  SlashCommandBuilder,
  PermissionFlagsBits,
  ActionRowBuilder,
  ButtonBuilder,
  ButtonStyle
} = require('discord.js');
const { createEmbed, createErrorEmbed } = require('../utils/embeds');

module.exports = {
  data: new SlashCommandBuilder()
    .setName('giveaway')
    .setDescription('بدء هدية (Giveaway) جديدة في السيرفر')
    .setDefaultMemberPermissions(PermissionFlagsBits.ManageGuild)
    .addSubcommand((sub) =>
      sub
        .setName('start')
        .setDescription('إنشاء جيف أواي')
        .addStringOption((opt) =>
          opt
            .setName('prize')
            .setDescription('الجائزة')
            .setRequired(true)
        )
        .addIntegerOption((opt) =>
          opt
            .setName('minutes')
            .setDescription('المدة بالدقائق')
            .setRequired(true)
            .setMinValue(1)
            .setMaxValue(10080)
        )
        .addIntegerOption((opt) =>
          opt
            .setName('winners')
            .setDescription('عدد الفائزين')
            .setRequired(false)
            .setMinValue(1)
            .setMaxValue(20)
        )
    ),

  async execute(interaction) {
    if (!interaction.guild) {
      return interaction.reply({
        embeds: [createErrorEmbed('غير متاح', 'هذا الأمر يعمل داخل السيرفرات فقط.')],
        ephemeral: true
      });
    }

    const prize = interaction.options.getString('prize').trim();
    const minutes = interaction.options.getInteger('minutes');
    const winnersCount = interaction.options.getInteger('winners') || 1;
    const durationMs = minutes * 60 * 1000;
    const endTime = Math.floor((Date.now() + durationMs) / 1000);

    const participants = new Set();

    const joinButton = new ButtonBuilder()
      .setCustomId(`giveaway_join_${Date.now()}`)
      .setLabel('مشاركة (0)')
      .setStyle(ButtonStyle.Primary)
      .setEmoji('🎉');

    const row = new ActionRowBuilder().addComponents(joinButton);

    const embed = createEmbed(
      `🎉 جيف أواي: ${prize}`,
      [
        `**الجائزة:** ${prize}`,
        `**عدد الفائزين:** ${winnersCount}`,
        `**ينتهي:** <t:${endTime}:R> (<t:${endTime}:f>)`,
        `**بواسطة:** ${interaction.user}`
      ].join('\n')
    );

    const message = await interaction.reply({
      embeds: [embed],
      components: [row],
      fetchReply: true
    });

    const collector = message.createMessageComponentCollector({
      time: durationMs
    });

    collector.on('collect', async (i) => {
      try {
        if (participants.has(i.user.id)) {
          participants.delete(i.user.id);
          await i.reply({
            content: 'تم إلغاء مشاركتك في الجيف أواي.',
            ephemeral: true
          });
        } else {
          participants.add(i.user.id);
          await i.reply({
            content: 'تم تسجيل مشاركتك بنجاح! بالتوفيق.',
            ephemeral: true
          });
        }

        const updatedButton = ButtonBuilder.from(joinButton).setLabel(
          `مشاركة (${participants.size})`
        );
        await message.edit({
          components: [new ActionRowBuilder().addComponents(updatedButton)]
        });
      } catch (err) {
        console.error('خطأ أثناء تحديث المشاركة في الجيف أواي:', err);
      }
    });

    collector.on('end', async () => {
      try {
        const disabledButton = ButtonBuilder.from(joinButton)
          .setDisabled(true)
          .setLabel(`انتهى (${participants.size} مشارك)`);

        const entries = Array.from(participants);

        if (entries.length === 0) {
          const noWinnerEmbed = createEmbed(
            `🎉 انتهى الجيف أواي: ${prize}`,
            'لم يشارك أحد في هذه الهدية.'
          );
          await message.edit({
            embeds: [noWinnerEmbed],
            components: [new ActionRowBuilder().addComponents(disabledButton)]
          });
          return;
        }

        const winners = [];
        const pool = [...entries];
        const count = Math.min(winnersCount, pool.length);

        for (let i = 0; i < count; i++) {
          const index = Math.floor(Math.random() * pool.length);
          winners.push(`<@${pool.splice(index, 1)[0]}>`);
        }

        const endEmbed = createEmbed(
          `🎉 انتهى الجيف أواي: ${prize}`,
          [
            `**الجائزة:** ${prize}`,
            `**الفائز/ين:** ${winners.join('، ')}`,
            `**إجمالي المشاركين:** ${participants.size}`
          ].join('\n')
        );

        await message.edit({
          embeds: [endEmbed],
          components: [new ActionRowBuilder().addComponents(disabledButton)]
        });

        await interaction.followUp({
          content: `مبروك ${winners.join('، ')}! فزتم بـ **${prize}**.`
        });
      } catch (err) {
        console.error('خطأ عند إنهاء الجيف أواي:', err);
      }
    });
  }
};
