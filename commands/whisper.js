const {
  SlashCommandBuilder,
  ActionRowBuilder,
  ButtonBuilder,
  ButtonStyle
} = require('discord.js');
const path = require('path');
const crypto = require('crypto');
const { readJson, writeJson } = require('../utils/jsonManager');
const { createInfoEmbed, createSuccessEmbed, createErrorEmbed } = require('../utils/embeds');

const WHISPERS_FILE = path.resolve(process.cwd(), 'data', 'whispers.json');

module.exports = {
  data: new SlashCommandBuilder()
    .setName('whisper')
    .setDescription('إرسال رسالة سرية (همسة) لعضو داخل القناة لا يقرأها غيره')
    .addUserOption((opt) =>
      opt.setName('user').setDescription('الشخص اللي تبي ترسل له الهمسة').setRequired(true)
    )
    .addStringOption((opt) =>
      opt
        .setName('message')
        .setDescription('نص الرسالة السرية')
        .setMaxLength(1000)
        .setRequired(true)
    )
    .addBooleanOption((opt) =>
      opt
        .setName('anonymous')
        .setDescription('هل تريد إخفاء اسمك عن المستلم؟ (افتراضي: لا)')
        .setRequired(false)
    ),

  async execute(interaction) {
    if (!interaction.guildId) {
      return interaction.reply({
        embeds: [createErrorEmbed('خطأ', 'هذا الأمر يعمل داخل السيرفرات فقط.')],
        ephemeral: true
      });
    }

    const target = interaction.options.getUser('user');
    const content = interaction.options.getString('message').trim();
    const anonymous = interaction.options.getBoolean('anonymous') ?? false;

    if (target.bot) {
      return interaction.reply({
        embeds: [createErrorEmbed('تنبيه', 'ما تقدر ترسل همسة لبوت.')],
        ephemeral: true
      });
    }

    const id = crypto.randomBytes(6).toString('hex');
    const allWhispers = readJson(WHISPERS_FILE, {});

    allWhispers[id] = {
      guildId: interaction.guildId,
      senderId: interaction.user.id,
      senderTag: interaction.user.tag,
      targetId: target.id,
      content,
      anonymous,
      createdAt: Date.now()
    };

    writeJson(WHISPERS_FILE, allWhispers);

    const publicEmbed = createInfoEmbed(
      'همسة سرية',
      `لديك همسة سرية يا ${target}\n${anonymous ? 'المرسل: **مجهول**' : `المرسل: ${interaction.user}`}\n\nاضغط الزر بالأسفل لقراءة الرسالة (تظهر لك وحدك).`
    );

    const row = new ActionRowBuilder().addComponents(
      new ButtonBuilder()
        .setCustomId(`whisper_read:${id}`)
        .setLabel('اقرأ الهمسة')
        .setStyle(ButtonStyle.Secondary)
    );

    await interaction.channel.send({
      content: `${target}`,
      embeds: [publicEmbed],
      components: [row]
    });

    return interaction.reply({
      embeds: [createSuccessEmbed('تم الإرسال', `تم إرسال همستك السرية إلى ${target}.`)],
      ephemeral: true
    });
  },

  WHISPERS_FILE
};
