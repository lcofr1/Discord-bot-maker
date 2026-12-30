const {
  SlashCommandBuilder,
  PermissionFlagsBits,
  ActionRowBuilder,
  ButtonBuilder,
  ButtonStyle,
  ModalBuilder,
  TextInputBuilder,
  TextInputStyle,
  ChannelType
} = require('discord.js');
const fs = require('fs');
const path = require('path');
const {
  createInfoEmbed,
  createSuccessEmbed,
  createErrorEmbed
} = require('../utils/embeds');

const DATA_PATH = path.resolve(process.cwd(), 'data', 'applications.json');
const SUBMISSIONS_PATH = path.resolve(process.cwd(), 'data', 'apply_submissions.json');

function ensureJsonFile(filePath, fallback) {
  if (!fs.existsSync(filePath)) {
    fs.mkdirSync(path.dirname(filePath), { recursive: true });
    fs.writeFileSync(filePath, JSON.stringify(fallback, null, 2), 'utf8');
  }
}

function loadJson(filePath, fallback) {
  ensureJsonFile(filePath, fallback);
  try {
    return JSON.parse(fs.readFileSync(filePath, 'utf8'));
  } catch {
    return fallback;
  }
}

function saveJson(filePath, data) {
  fs.mkdirSync(path.dirname(filePath), { recursive: true });
  fs.writeFileSync(filePath, JSON.stringify(data, null, 2), 'utf8');
}

function getGuildConfig(guildId) {
  const data = loadJson(DATA_PATH, {});
  if (!data[guildId]) {
    data[guildId] = {
      reviewChannel: null,
      acceptChannel: null,
      rejectChannel: null,
      acceptRole: null,
      questions: [],
      isOpen: true,
      cooldownHours: 72,
      panelChannelId: null,
      panelMessageId: null,
      panelTitle: null,
      panelDescription: null
    };
    saveJson(DATA_PATH, data);
  }
  return data[guildId];
}

function updateGuildConfig(guildId, updater) {
  const data = loadJson(DATA_PATH, {});
  const cfg = getGuildConfig(guildId);
  updater(cfg);
  data[guildId] = cfg;
  saveJson(DATA_PATH, data);
  return cfg;
}

function setSubmissionStatus(guildId, userId, statusObj) {
  const data = loadJson(SUBMISSIONS_PATH, {});
  data[`${guildId}_${userId}`] = {
    ...statusObj,
    updatedAt: Date.now()
  };
  saveJson(SUBMISSIONS_PATH, data);
}

function getSubmissionStatus(guildId, userId) {
  const data = loadJson(SUBMISSIONS_PATH, {});
  return data[`${guildId}_${userId}`] || null;
}

function buildProgressBar(current, total) {
  const size = 8;
  const filled = Math.min(size, Math.max(0, Math.round((current / total) * size)));
  return `[${'▓'.repeat(filled)}${'░'.repeat(size - filled)}] ${current} / ${total}`;
}

function formatRemaining(ms) {
  const totalMinutes = Math.ceil(ms / 60000);
  const hours = Math.floor(totalMinutes / 60);
  const minutes = totalMinutes % 60;
  if (hours >= 24) {
    const days = Math.floor(hours / 24);
    const remHours = hours % 24;
    return `${days} يوم و ${remHours} ساعة`;
  }
  if (hours > 0) return `${hours} ساعة و ${minutes} دقيقة`;
  return `${minutes} دقيقة`;
}

function buildPanelComponents(isOpen) {
  return [
    new ActionRowBuilder().addComponents(
      new ButtonBuilder()
        .setCustomId('apply_start')
        .setLabel(isOpen ? 'تقديم' : 'التقديم مغلق')
        .setStyle(isOpen ? ButtonStyle.Secondary : ButtonStyle.Danger)
        .setDisabled(!isOpen)
    )
  ];
}

const activeSessions = new Map();

module.exports = {
  data: new SlashCommandBuilder()
    .setName('apply')
    .setDescription('نظام تقديم SOVA (رسائل في الخاص + مقابلة + كولداون + حالة)')
    .setDefaultMemberPermissions(PermissionFlagsBits.ManageGuild)
    .addSubcommand((sub) =>
      sub
        .setName('setup')
        .setDescription('إعداد قنوات لوق اللوحات والقبول والرفض والرتبة')
        .addChannelOption((opt) =>
          opt
            .setName('review_channel')
            .setDescription('قناة لوق اللوحات (استقبال الطلبات الجديدة)')
            .addChannelTypes(ChannelType.GuildText)
            .setRequired(true)
        )
        .addChannelOption((opt) =>
          opt
            .setName('accept_channel')
            .setDescription('قناة لوق القبول')
            .addChannelTypes(ChannelType.GuildText)
            .setRequired(true)
        )
        .addChannelOption((opt) =>
          opt
            .setName('reject_channel')
            .setDescription('قناة لوق الرفض')
            .addChannelTypes(ChannelType.GuildText)
            .setRequired(true)
        )
        .addRoleOption((opt) =>
          opt
            .setName('accept_role')
            .setDescription('الرتبة التي تعطى للمقبول تلقائياً (اختياري)')
            .setRequired(false)
        )
    )
    .addSubcommand((sub) =>
      sub
        .setName('addquestion')
        .setDescription('إضافة سؤال جديد لنموذج التقديم')
        .addStringOption((opt) =>
          opt.setName('question').setDescription('نص السؤال').setRequired(true)
        )
    )
    .addSubcommand((sub) =>
      sub
        .setName('removequestion')
        .setDescription('حذف سؤال برقم ترتيبه')
        .addIntegerOption((opt) =>
          opt
            .setName('number')
            .setDescription('رقم السؤال (مثلاً 1)')
            .setRequired(true)
            .setMinValue(1)
        )
    )
    .addSubcommand((sub) =>
      sub.setName('questions').setDescription('عرض الأسئلة الحالية وإعدادات القنوات')
    )
    .addSubcommand((sub) =>
      sub
        .setName('panel')
        .setDescription('إرسال لوحة التقديم في القناة الحالية')
        .addStringOption((opt) =>
          opt.setName('title').setDescription('عنوان اللوحة').setRequired(false)
        )
        .addStringOption((opt) =>
          opt.setName('description').setDescription('وصف اللوحة').setRequired(false)
        )
    )
    .addSubcommand((sub) =>
      sub.setName('toggle').setDescription('فتح أو إغلاق التقديم وتحديث اللوحة تلقائياً')
    )
    .addSubcommand((sub) =>
      sub
        .setName('cooldown')
        .setDescription('تحديد مدة الانتظار بعد الرفض بالساعات')
        .addIntegerOption((opt) =>
          opt
            .setName('hours')
            .setDescription('عدد الساعات (0 لإلغاء الكولداون)')
            .setRequired(true)
            .setMinValue(0)
            .setMaxValue(720)
        )
    )
    .addSubcommand((sub) =>
      sub.setName('status').setDescription('فحص حالة طلب تقديمك الحالي')
    ),

  async execute(interaction) {
    const sub = interaction.options.getSubcommand();
    const guildId = interaction.guild.id;

    if (sub === 'setup') {
      const reviewChannel = interaction.options.getChannel('review_channel');
      const acceptChannel = interaction.options.getChannel('accept_channel');
      const rejectChannel = interaction.options.getChannel('reject_channel');
      const acceptRole = interaction.options.getRole('accept_role');

      updateGuildConfig(guildId, (cfg) => {
        cfg.reviewChannel = reviewChannel.id;
        cfg.acceptChannel = acceptChannel.id;
        cfg.rejectChannel = rejectChannel.id;
        cfg.acceptRole = acceptRole ? acceptRole.id : null;
      });

      return interaction.reply({
        embeds: [
          createSuccessEmbed(
            'تم حفظ إعدادات التقديم',
            [
              `**لوق اللوحات:** ${reviewChannel}`,
              `**لوق القبول:** ${acceptChannel}`,
              `**لوق الرفض:** ${rejectChannel}`,
              `**رتبة القبول:** ${acceptRole ? acceptRole : 'غير محددة'}`
            ].join('\n')
          )
        ],
        ephemeral: true
      });
    }

    if (sub === 'addquestion') {
      const questionText = interaction.options.getString('question').trim();
      const cfg = updateGuildConfig(guildId, (c) => {
        c.questions.push(questionText);
      });

      return interaction.reply({
        embeds: [
          createSuccessEmbed(
            'تمت إضافة السؤال',
            `**رقم السؤال:** ${cfg.questions.length}\n**النص:** ${questionText}`
          )
        ],
        ephemeral: true
      });
    }

    if (sub === 'removequestion') {
      const num = interaction.options.getInteger('number');
      const cfg = getGuildConfig(guildId);

      if (num > cfg.questions.length) {
        return interaction.reply({
          embeds: [
            createErrorEmbed('رقم غير صحيح', `عدد الأسئلة الحالي هو **${cfg.questions.length}** فقط.`)
          ],
          ephemeral: true
        });
      }

      let removed = '';
      updateGuildConfig(guildId, (c) => {
        removed = c.questions.splice(num - 1, 1)[0];
      });

      return interaction.reply({
        embeds: [createSuccessEmbed('تم حذف السؤال', `تم حذف السؤال رقم **${num}**:\n${removed}`)],
        ephemeral: true
      });
    }

    if (sub === 'questions') {
      const cfg = getGuildConfig(guildId);
      const qList = cfg.questions.length
        ? cfg.questions.map((q, i) => `**${i + 1}.** ${q}`).join('\n')
        : 'لا توجد أسئلة مضافة بعد. استخدم `/apply addquestion`.';

      return interaction.reply({
        embeds: [
          createInfoEmbed(
            'إعدادات وأسئلة التقديم',
            [
              `**الحالة:** ${cfg.isOpen ? 'مفتوح' : 'مغلق'}`,
              `**مدة الكولداون:** ${cfg.cooldownHours || 0} ساعة`,
              `**لوق اللوحات:** ${cfg.reviewChannel ? `<#${cfg.reviewChannel}>` : 'غير محدد'}`,
              `**لوق القبول:** ${cfg.acceptChannel ? `<#${cfg.acceptChannel}>` : 'غير محدد'}`,
              `**لوق الرفض:** ${cfg.rejectChannel ? `<#${cfg.rejectChannel}>` : 'غير محدد'}`,
              `**رتبة القبول:** ${cfg.acceptRole ? `<@&${cfg.acceptRole}>` : 'غير محددة'}`,
              '',
              '**الأسئلة الحالية:**',
              qList
            ].join('\n')
          )
        ],
        ephemeral: true
      });
    }

    if (sub === 'panel') {
      const cfg = getGuildConfig(guildId);

      if (!cfg.reviewChannel || !cfg.acceptChannel || !cfg.rejectChannel) {
        return interaction.reply({
          embeds: [createErrorEmbed('الإعداد ناقص', 'استخدم `/apply setup` أولاً لتحديد القنوات الثلاث.')],
          ephemeral: true
        });
      }

      if (cfg.questions.length === 0) {
        return interaction.reply({
          embeds: [
            createErrorEmbed('لا توجد أسئلة', 'أضف سؤالاً واحداً على الأقل باستخدام `/apply addquestion`.')
          ],
          ephemeral: true
        });
      }

      const title = interaction.options.getString('title') || `تقديم ${interaction.guild.name}`;
      const description =
        interaction.options.getString('description') ||
        'اضغط على زر **تقديم** لبدء التقديم في الخاص.\nتأكد من فتح الرسائل الخاصة (DM).';

      const panelMsg = await interaction.channel.send({
        embeds: [createInfoEmbed(title, description)],
        components: buildPanelComponents(cfg.isOpen)
      });

      updateGuildConfig(guildId, (c) => {
        c.panelChannelId = interaction.channel.id;
        c.panelMessageId = panelMsg.id;
        c.panelTitle = title;
        c.panelDescription = description;
      });

      return interaction.reply({
        embeds: [createSuccessEmbed('تم الإرسال', 'تم إرسال لوحة التقديم بنجاح.')],
        ephemeral: true
      });
    }

    if (sub === 'toggle') {
      const cfg = updateGuildConfig(guildId, (c) => {
        c.isOpen = !c.isOpen;
      });

      if (cfg.panelChannelId && cfg.panelMessageId) {
        const panelCh = interaction.guild.channels.cache.get(cfg.panelChannelId);
        const panelMsg = await panelCh?.messages.fetch(cfg.panelMessageId).catch(() => null);
        if (panelMsg) {
          const desc = cfg.isOpen
            ? cfg.panelDescription || 'اضغط على زر **تقديم** لبدء التقديم في الخاص.'
            : `${cfg.panelDescription || 'لوحة التقديم'}\n\n**التقديم مغلق مؤقتاً.**`;
          await panelMsg
            .edit({
              embeds: [createInfoEmbed(cfg.panelTitle || `تقديم ${interaction.guild.name}`, desc)],
              components: buildPanelComponents(cfg.isOpen)
            })
            .catch(() => {});
        }
      }

      return interaction.reply({
        embeds: [
          createSuccessEmbed(
            'تم تحديث الحالة',
            `التقديم الآن: **${cfg.isOpen ? 'مفتوح' : 'مغلق'}**.`
          )
        ],
        ephemeral: true
      });
    }

    if (sub === 'cooldown') {
      const hours = interaction.options.getInteger('hours');
      updateGuildConfig(guildId, (c) => {
        c.cooldownHours = hours;
      });

      return interaction.reply({
        embeds: [
          createSuccessEmbed(
            'تم تحديث الكولداون',
            hours === 0
              ? 'تم إلغاء مدة الانتظار بعد الرفض.'
              : `تم ضبط مدة الانتظار بعد الرفض على **${hours} ساعة**.`
          )
        ],
        ephemeral: true
      });
    }

    if (sub === 'status') {
      const subStatus = getSubmissionStatus(guildId, interaction.user.id);
      if (!subStatus) {
        return interaction.reply({
          embeds: [createInfoEmbed('حالة التقديم', 'لا يوجد لديك طلب تقديم مسجل حالياً.')],
          ephemeral: true
        });
      }

      const lines = [
        `**الحالة:** ${subStatus.status}`,
        subStatus.reason ? `**السبب:** ${subStatus.reason}` : null,
        subStatus.byTag ? `**بواسطة:** ${subStatus.byTag}` : null
      ].filter(Boolean);

      return interaction.reply({
        embeds: [createInfoEmbed('حالة طلبك', lines.join('\n'))],
        ephemeral: true
      });
    }
  },
  async handleComponent(interaction) {
    // 1. بدء التقديم في الخاص (رسائل نصية سؤال وراء سؤال + شريط تقدم)
    if (interaction.isButton() && interaction.customId === 'apply_start') {
      const guildId = interaction.guild.id;
      const userId = interaction.user.id;
      const cfg = getGuildConfig(guildId);

      if (!cfg.isOpen) {
        return interaction.reply({
          embeds: [createErrorEmbed('التقديم مغلق', 'التقديم مغلق حالياً من الإدارة.')],
          ephemeral: true
        });
      }

      if (!cfg.reviewChannel || cfg.questions.length === 0) {
        return interaction.reply({
          embeds: [createErrorEmbed('التقديم غير جاهز', 'الإدارة لم تكمل إعداد التقديم بعد.')],
          ephemeral: true
        });
      }

      const prev = getSubmissionStatus(guildId, userId);
      if (prev?.status === 'قيد المراجعة') {
        return interaction.reply({
          embeds: [createErrorEmbed('طلب قيد المراجعة', 'لديك طلب سابق قيد المراجعة حالياً.')],
          ephemeral: true
        });
      }

      if (prev?.status === 'مرفوض' && cfg.cooldownHours > 0) {
        const cooldownMs = cfg.cooldownHours * 60 * 60 * 1000;
        const elapsed = Date.now() - (prev.updatedAt || 0);
        if (elapsed < cooldownMs) {
          return interaction.reply({
            embeds: [
              createErrorEmbed(
                'فترة انتظار',
                `تم رفض طلبك سابقاً. يمكنك إعادة التقديم بعد **${formatRemaining(cooldownMs - elapsed)}**.`
              )
            ],
            ephemeral: true
          });
        }
      }

      const key = `${guildId}_${userId}`;
      if (activeSessions.has(key)) {
        return interaction.reply({
          embeds: [createErrorEmbed('طلب مفتوح', 'لديك تقديم شغال حالياً في الخاص، أكمله أو اضغط إلغاء.')],
          ephemeral: true
        });
      }

      let dmChannel;
      let introMsg;
      try {
        dmChannel = await interaction.user.createDM();
        const cancelRow = new ActionRowBuilder().addComponents(
          new ButtonBuilder()
            .setCustomId(`apply_cancel_${key}`)
            .setLabel('إلغاء التقديم')
            .setStyle(ButtonStyle.Danger)
        );

        introMsg = await dmChannel.send({
          embeds: [
            createInfoEmbed(
              `بدء التقديم في ${interaction.guild.name}`,
              `عدد الأسئلة: **${cfg.questions.length}**\nأجب عن كل سؤال برسالة عادية في الخاص.\nاكتب **إلغاء** أو اضغط **إلغاء التقديم** في أي وقت.`
            )
          ],
          components: [cancelRow]
        });
      } catch {
        return interaction.reply({
          embeds: [
            createErrorEmbed(
              'الخاص مغلق',
              'افتح الرسائل الخاصة (DM) في إعدادات الديسكورد ثم جرّب مرة أخرى.'
            )
          ],
          ephemeral: true
        });
      }

      const collector = dmChannel.createMessageCollector({
        filter: (m) => m.author.id === userId && !m.author.bot,
        time: 10 * 60 * 1000
      });

      const session = {
        index: 0,
        answers: [],
        collector,
        introMsg,
        finished: false
      };
      activeSessions.set(key, session);

      await interaction.reply({
        embeds: [createSuccessEmbed('تم إرسال الأسئلة', 'تفقد رسائلك الخاصة الآن.')],
        ephemeral: true
      });

      const sendCurrentQuestion = async () => {
        const q = cfg.questions[session.index];
        const bar = buildProgressBar(session.index + 1, cfg.questions.length);
        await dmChannel
          .send({
            embeds: [createInfoEmbed(`السؤال ${session.index + 1} / ${cfg.questions.length}`, `${bar}\n\n${q}`)]
          })
          .catch(() => {});
      };

      await sendCurrentQuestion();

      collector.on('collect', async (msg) => {
        if (session.finished) return;

        const text = msg.content.trim();
        if (!text) return;

        const normalized = text.replace(/\s+/g, '').toLowerCase();
        if (normalized === 'إلغاء' || normalized === 'الغاء' || normalized === 'cancel') {
          session.finished = true;
          collector.stop('cancelled');
          await introMsg.edit({ components: [] }).catch(() => {});
          await dmChannel
            .send({ embeds: [createErrorEmbed('تم الإلغاء', 'تم إلغاء تقديمك بنجاح.')] })
            .catch(() => {});
          return;
        }

        session.answers.push({
          question: cfg.questions[session.index],
          answer: text
        });
        session.index += 1;

        if (session.index < cfg.questions.length) {
          await sendCurrentQuestion();
        } else {
          session.finished = true;
          collector.stop('completed');
          await introMsg.edit({ components: [] }).catch(() => {});

          const reviewChannel = interaction.guild.channels.cache.get(cfg.reviewChannel);
          if (!reviewChannel) {
            await dmChannel
              .send({ embeds: [createErrorEmbed('خطأ', 'تعذر العثور على قناة لوق اللوحات.')] })
              .catch(() => {});
            return;
          }

          setSubmissionStatus(guildId, userId, { status: 'قيد المراجعة' });

          const fieldsText = session.answers
            .map((item, idx) => `**${idx + 1}. ${item.question}**\n${item.answer}`)
            .join('\n\n')
            .slice(0, 3800);

          const reviewEmbed = createInfoEmbed(
            `طلب تقديم جديد — ${interaction.user.tag}`,
            `**المتقدم:** ${interaction.user} (\`${interaction.user.id}\`)\n\n${fieldsText}`
          );

          const buttons = new ActionRowBuilder().addComponents(
            new ButtonBuilder()
              .setCustomId(`apply_accept_${userId}`)
              .setLabel('قبول')
              .setStyle(ButtonStyle.Success),
            new ButtonBuilder()
              .setCustomId(`apply_interview_${userId}`)
              .setLabel('مقابلة')
              .setStyle(ButtonStyle.Primary),
            new ButtonBuilder()
              .setCustomId(`apply_reject_${userId}`)
              .setLabel('رفض')
              .setStyle(ButtonStyle.Danger)
          );

          await reviewChannel.send({ embeds: [reviewEmbed], components: [buttons] });
          await dmChannel
            .send({
              embeds: [createSuccessEmbed('تم إرسال طلبك', 'تم استلام إجاباتك وإرسالها إلى لوق اللوحات.')]
            })
            .catch(() => {});
        }
      });

      collector.on('end', async (_collected, reason) => {
        activeSessions.delete(key);
        if (!session.finished && reason === 'time') {
          await introMsg.edit({ components: [] }).catch(() => {});
          await dmChannel
            .send({
              embeds: [
                createErrorEmbed('انتهى الوقت', 'انتهى وقت التقديم (10 دقائق). يمكنك إعادة التقديم من اللوحة.')
              ]
            })
            .catch(() => {});
        }
      });

      return true;
    }

    // 2. إلغاء التقديم عبر الزر
    if (interaction.isButton() && interaction.customId.startsWith('apply_cancel_')) {
      const key = interaction.customId.replace('apply_cancel_', '');
      const session = activeSessions.get(key);

      if (!key.endsWith(`_${interaction.user.id}`)) {
        return interaction.reply({
          embeds: [createErrorEmbed('غير مسموح', 'هذا الزر خاص بصاحب التقديم فقط.')],
          ephemeral: true
        });
      }

      if (session) {
        session.finished = true;
        session.collector.stop('cancelled');
        activeSessions.delete(key);
      }

      await interaction.message.edit({ components: [] }).catch(() => {});
      return interaction.reply({
        embeds: [createErrorEmbed('تم الإلغاء', 'تم إلغاء تقديمك بنجاح.')],
        ephemeral: true
      });
    }

    // 3. قبول مبدئي (مقابلة)
    if (interaction.isButton() && interaction.customId.startsWith('apply_interview_')) {
      if (!interaction.memberPermissions.has(PermissionFlagsBits.ManageGuild)) {
        return interaction.reply({
          embeds: [createErrorEmbed('غير مصرح', 'ليس لديك صلاحية استدعاء المقابلات.')],
          ephemeral: true
        });
      }

      const applicantId = interaction.customId.replace('apply_interview_', '');
      const member = await interaction.guild.members.fetch(applicantId).catch(() => null);

      setSubmissionStatus(interaction.guild.id, applicantId, {
        status: 'مقابلة',
        byTag: interaction.user.tag
      });

      if (member) {
        await member
          .send({
            embeds: [
              createInfoEmbed(
                `دعوة مقابلة — ${interaction.guild.name}`,
                `تم ترشيحك لمقابلة مبدئية بواسطة ${interaction.user}. يرجى متابعة الإدارة في السيرفر.`
              )
            ]
          })
          .catch(() => {});
      }

      const oldEmbed = interaction.message.embeds[0];
      const interviewEmbed = createInfoEmbed(
        `تمت الدعوة لمقابلة — ${oldEmbed?.title?.replace('طلب تقديم جديد — ', '') || applicantId}`,
        `${oldEmbed?.description || ''}\n\n**الحالة:** مقابلة\n**بواسطة:** ${interaction.user}`
      );

      const decisionButtons = new ActionRowBuilder().addComponents(
        new ButtonBuilder()
          .setCustomId(`apply_accept_${applicantId}`)
          .setLabel('قبول')
          .setStyle(ButtonStyle.Success),
        new ButtonBuilder()
          .setCustomId(`apply_reject_${applicantId}`)
          .setLabel('رفض')
          .setStyle(ButtonStyle.Danger)
      );

      await interaction.message.edit({ embeds: [interviewEmbed], components: [decisionButtons] }).catch(() => {});
      return interaction.reply({
        embeds: [createSuccessEmbed('تم الإرسال', `تم إرسال دعوة المقابلة إلى <@${applicantId}>.`)],
        ephemeral: true
      });
    }

    // 4. قبول الطلب
    if (interaction.isButton() && interaction.customId.startsWith('apply_accept_')) {
      if (!interaction.memberPermissions.has(PermissionFlagsBits.ManageGuild)) {
        return interaction.reply({
          embeds: [createErrorEmbed('غير مصرح', 'ليس لديك صلاحية قبول الطلبات.')],
          ephemeral: true
        });
      }

      const applicantId = interaction.customId.replace('apply_accept_', '');
      const cfg = getGuildConfig(interaction.guild.id);
      const member = await interaction.guild.members.fetch(applicantId).catch(() => null);

      if (member && cfg.acceptRole) {
        await member.roles.add(cfg.acceptRole).catch(() => {});
      }

      setSubmissionStatus(interaction.guild.id, applicantId, {
        status: 'مقبول',
        byTag: interaction.user.tag
      });

      if (member) {
        await member
          .send({
            embeds: [
              createSuccessEmbed(
                `مبروك! تم قبولك في تقديم ${interaction.guild.name}`,
                `تم قبول طلبك في سيرفر **${interaction.guild.name}** بواسطة ${interaction.user}.`
              )
            ]
          })
          .catch(() => {});
      }

      const oldEmbed = interaction.message.embeds[0];
      const acceptedEmbed = createSuccessEmbed(
        `طلب مقبول — ${oldEmbed?.title?.replace('طلب تقديم جديد — ', '') || applicantId}`,
        `${oldEmbed?.description || ''}\n\n**الحالة:** مقبول\n**بواسطة:** ${interaction.user}`
      );

      if (cfg.acceptChannel) {
        const acceptCh = interaction.guild.channels.cache.get(cfg.acceptChannel);
        if (acceptCh) await acceptCh.send({ embeds: [acceptedEmbed] }).catch(() => {});
      }

      await interaction.message.edit({ embeds: [acceptedEmbed], components: [] }).catch(() => {});
      return interaction.reply({
        embeds: [createSuccessEmbed('تم القبول', `تم قبول <@${applicantId}> وإرسال الطلب للوق القبول.`)],
        ephemeral: true
      });
    }

    // 5. رفض الطلب (فتح Modal السبب)
    if (interaction.isButton() && interaction.customId.startsWith('apply_reject_')) {
      if (!interaction.memberPermissions.has(PermissionFlagsBits.ManageGuild)) {
        return interaction.reply({
          embeds: [createErrorEmbed('غير مصرح', 'ليس لديك صلاحية رفض الطلبات.')],
          ephemeral: true
        });
      }

      const applicantId = interaction.customId.replace('apply_reject_', '');
      const modal = new ModalBuilder()
        .setCustomId(`apply_reject_modal_${applicantId}_${interaction.message.id}`)
        .setTitle('سبب رفض الطلب');

      const reasonInput = new TextInputBuilder()
        .setCustomId('reject_reason')
        .setLabel('اكتب سبب الرفض')
        .setStyle(TextInputStyle.Paragraph)
        .setRequired(true)
        .setMaxLength(500);

      modal.addComponents(new ActionRowBuilder().addComponents(reasonInput));
      return interaction.showModal(modal);
    }

    // 6. إرسال سبب الرفض
    if (interaction.isModalSubmit() && interaction.customId.startsWith('apply_reject_modal_')) {
      const parts = interaction.customId.split('_');
      const applicantId = parts[3];
      const messageId = parts[4];
      const reason = interaction.fields.getTextInputValue('reject_reason').trim();
      const cfg = getGuildConfig(interaction.guild.id);

      setSubmissionStatus(interaction.guild.id, applicantId, {
        status: 'مرفوض',
        reason,
        byTag: interaction.user.tag
      });

      const member = await interaction.guild.members.fetch(applicantId).catch(() => null);
      if (member) {
        await member
          .send({
            embeds: [
              createErrorEmbed(
                `تم رفض طلبك في ${interaction.guild.name}`,
                `نعتذر، تم رفض تقديمك بواسطة ${interaction.user}.\n**السبب:** ${reason}`
              )
            ]
          })
          .catch(() => {});
      }

      const reviewMsg = await interaction.channel.messages.fetch(messageId).catch(() => null);
      const oldEmbed = reviewMsg?.embeds[0];

      const rejectedEmbed = createErrorEmbed(
        `طلب مرفوض — ${oldEmbed?.title?.replace('طلب تقديم جديد — ', '') || applicantId}`,
        `${oldEmbed?.description || ''}\n\n**الحالة:** مرفوض\n**بواسطة:** ${interaction.user}\n**السبب:** ${reason}`
      );

      if (cfg.rejectChannel) {
        const rejectCh = interaction.guild.channels.cache.get(cfg.rejectChannel);
        if (rejectCh) await rejectCh.send({ embeds: [rejectedEmbed] }).catch(() => {});
      }

      if (reviewMsg) {
        await reviewMsg.edit({ embeds: [rejectedEmbed], components: [] }).catch(() => {});
      }

      return interaction.reply({
        embeds: [createSuccessEmbed('تم الرفض', `تم رفض <@${applicantId}> وإرسال السبب للعضو وللوق الرفض.`)],
        ephemeral: true
      });
    }

    return false;
  }
};
