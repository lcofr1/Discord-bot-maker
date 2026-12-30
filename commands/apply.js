const {
  SlashCommandBuilder,
  PermissionFlagsBits,
  ChannelType,
  ActionRowBuilder,
  ButtonBuilder,
  ButtonStyle,
  ModalBuilder,
  TextInputBuilder,
  TextInputStyle
} = require('discord.js');
const path = require('path');
const crypto = require('crypto');
const { readJson, writeJson } = require('../utils/jsonManager');
const { createInfoEmbed, createErrorEmbed } = require('../utils/embeds');

const APPLY_FILE = path.resolve(process.cwd(), 'data', 'applications.json');
const QUESTIONS_PER_PAGE = 5;

function buildPanelEmbed(config) {
  const statusText = config.isOpen ? 'مفتوح' : 'مغلق مؤقتاً';
  const embed = createInfoEmbed(
    config.title || 'تقديم الإدارة',
    `${config.description || 'اضغط الزر بالأسفل لبدء التقديم.'}\n\n**الحالة:** ${statusText}\n**عدد الأسئلة:** ${config.questions?.length || 0}`
  );
  if (config.image) {
    embed.setImage(config.image);
  }
  return embed;
}

function buildPanelButtons(isOpen = true) {
  return new ActionRowBuilder().addComponents(
    new ButtonBuilder()
      .setCustomId('apply_start')
      .setLabel(isOpen ? 'بدء التقديم' : 'التقديم مغلق')
      .setStyle(isOpen ? ButtonStyle.Success : ButtonStyle.Secondary)
      .setDisabled(!isOpen)
  );
}

function buildReviewButtons(appId, disabled = false) {
  return new ActionRowBuilder().addComponents(
    new ButtonBuilder()
      .setCustomId(`apply_review:${appId}:approve`)
      .setLabel('قبول')
      .setStyle(ButtonStyle.Success)
      .setDisabled(disabled),
    new ButtonBuilder()
      .setCustomId(`apply_review:${appId}:reject`)
      .setLabel('رفض')
      .setStyle(ButtonStyle.Danger)
      .setDisabled(disabled)
  );
}

function buildQuestionsModal(customId, title, questionsSlice, startIndex, isSetup = false) {
  const modal = new ModalBuilder().setCustomId(customId).setTitle(title.slice(0, 45));

  for (let i = 0; i < questionsSlice.length; i++) {
    const qNumber = startIndex + i + 1;
    const input = new TextInputBuilder()
      .setCustomId(`q_${i}`)
      .setLabel(
        isSetup
          ? `نص السؤال رقم ${qNumber}`
          : String(questionsSlice[i]).slice(0, 45)
      )
      .setStyle(isSetup ? TextInputStyle.Short : TextInputStyle.Paragraph)
      .setRequired(true);

    if (isSetup) {
      input.setPlaceholder(`مثال: اكتب السؤال ${qNumber} هنا`);
    }

    modal.addComponents(new ActionRowBuilder().addComponents(input));
  }

  return modal;
}

module.exports = {
  data: new SlashCommandBuilder()
    .setName('apply-setup')
    .setDescription('إعداد وتخصيص لوحة تقديم الإدارة بالصفحات')
    .setDefaultMemberPermissions(PermissionFlagsBits.ManageGuild)
    .addChannelOption((opt) =>
      opt
        .setName('panel_channel')
        .setDescription('الروم الذي ستنزل فيه لوحة التقديم')
        .addChannelTypes(ChannelType.GuildText)
        .setRequired(true)
    )
    .addChannelOption((opt) =>
      opt
        .setName('log_channel')
        .setDescription('لوق التقديم الذي ستصل إليه طلبات الأعضاء')
        .addChannelTypes(ChannelType.GuildText)
        .setRequired(true)
    )
    .addStringOption((opt) =>
      opt
        .setName('title')
        .setDescription('اسم اللوحة (مثال: تقديم الإدارة)')
        .setMaxLength(100)
        .setRequired(true)
    )
    .addStringOption((opt) =>
      opt
        .setName('description')
        .setDescription('وصف اللوحة وشروط التقديم')
        .setMaxLength(1500)
        .setRequired(true)
    )
    .addIntegerOption((opt) =>
      opt
        .setName('questions_count')
        .setDescription('عدد الأسئلة (من 1 إلى 20)')
        .setMinValue(1)
        .setMaxValue(20)
        .setRequired(true)
    )
    .addStringOption((opt) =>
      opt
        .setName('image')
        .setDescription('رابط صورة اللوحة (اختياري)')
        .setRequired(false)
    )
    .addRoleOption((opt) =>
      opt
        .setName('accept_role')
        .setDescription('رتبة تعطى تلقائياً عند القبول (اختياري)')
        .setRequired(false)
    ),

  async execute(interaction) {
    if (!interaction.guildId) {
      return interaction.reply({
        embeds: [createErrorEmbed('خطأ', 'هذا الأمر يعمل داخل السيرفرات فقط.')],
        ephemeral: true
      });
    }

    const panelChannel = interaction.options.getChannel('panel_channel');
    const logChannel = interaction.options.getChannel('log_channel');
    const title = interaction.options.getString('title').trim();
    const description = interaction.options.getString('description').trim();
    const totalQuestions = interaction.options.getInteger('questions_count');
    const image = interaction.options.getString('image')?.trim() || null;
    const acceptRole = interaction.options.getRole('accept_role');

    const setupId = crypto.randomBytes(4).toString('hex');
    const allData = readJson(APPLY_FILE, {});
    if (!allData[interaction.guildId]) {
      allData[interaction.guildId] = { config: null, items: {}, drafts: {}, setupDrafts: {} };
    }
    if (!allData[interaction.guildId].setupDrafts) {
      allData[interaction.guildId].setupDrafts = {};
    }

    allData[interaction.guildId].setupDrafts[setupId] = {
      panelChannelId: panelChannel.id,
      logChannelId: logChannel.id,
      title,
      description,
      image,
      acceptRoleId: acceptRole ? acceptRole.id : null,
      totalQuestions,
      questions: []
    };
    writeJson(APPLY_FILE, allData);

    const firstBatchCount = Math.min(QUESTIONS_PER_PAGE, totalQuestions);
    const fakeSlice = Array.from({ length: firstBatchCount });
    const modal = buildQuestionsModal(
      `apply_setup_modal:${setupId}:0`,
      `إعداد الأسئلة (1 - ${firstBatchCount})`,
      fakeSlice,
      0,
      true
    );

    return await interaction.showModal(modal);
  },

  APPLY_FILE,
  QUESTIONS_PER_PAGE,
  buildPanelEmbed,
  buildPanelButtons,
  buildReviewButtons,
  buildQuestionsModal
};
