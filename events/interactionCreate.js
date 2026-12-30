const {
  Events,
  ModalBuilder,
  TextInputBuilder,
  TextInputStyle,
  ActionRowBuilder,
  ButtonBuilder,
  ButtonStyle
} = require('discord.js');
const path = require('path');
const crypto = require('crypto');
const { readJson, writeJson } = require('../utils/jsonManager');
const { createSuccessEmbed, createErrorEmbed, createInfoEmbed } = require('../utils/embeds');
const applyCmd = require('../commands/apply');

const SHORTCUTS_FILE = path.resolve(process.cwd(), 'data', 'shortcuts.json');
const SUGGEST_FILE = path.resolve(process.cwd(), 'data', 'suggestions.json');

const COMMAND_LABELS = {
  timeout: 'تايم',
  lock: 'قفل',
  unlock: 'فتح',
  ban: 'حظر',
  clear: 'مسح',
  warn: 'تحذير',
  kick: 'طرد',
  unban: 'فك حظر',
  untimeout: 'فك تايم',
  slowmode: 'بطيء',
  pin: 'تثبيت',
  say: 'إعلان'
};

const COMMAND_EXAMPLES = {
  timeout: 'مثال: اص @عضو 10m',
  lock: 'مثال: قفل',
  unlock: 'مثال: فتح',
  ban: 'مثال: حظر @عضو مخالفة',
  clear: 'مثال: مسح 15',
  warn: 'مثال: تحذير @عضو سبام',
  kick: 'مثال: طرد @عضو مخالفة',
  unban: 'مثال: فك_حظر 123456789012345678',
  untimeout: 'مثال: فك_تايم @عضو',
  slowmode: 'مثال: بطيء 10',
  pin: 'مثال: تثبيت',
  say: 'مثال: قول أهلاً بالجميع'
};

module.exports = {
  name: Events.InteractionCreate,

  async execute(interaction, client) {
    try {
      if (interaction.isChatInputCommand()) {
        const command = client.commands?.get(interaction.commandName);
        if (!command) {
          return interaction.reply({
            embeds: [createErrorEmbed('غير موجود', 'هذا الأمر غير مسجّل حالياً.')],
            ephemeral: true
          });
        }
        return await command.execute(interaction, client);
      }

      if (interaction.isButton() && interaction.customId.startsWith('shortcut_btn:')) {
        const commandKey = interaction.customId.split(':')[1];
        const label = COMMAND_LABELS[commandKey] || commandKey;
        const placeholder = COMMAND_EXAMPLES[commandKey] || 'مثال: اختصار_سريع';

        const modal = new ModalBuilder()
          .setCustomId(`shortcut_modal:${commandKey}`)
          .setTitle(`اختصار: ${label}`);

        const input = new TextInputBuilder()
          .setCustomId('shortcut_word')
          .setLabel(`اكتب الاختصار لأمر "${label}"`)
          .setStyle(TextInputStyle.Short)
          .setPlaceholder(placeholder)
          .setRequired(true);

        modal.addComponents(new ActionRowBuilder().addComponents(input));
        return await interaction.showModal(modal);
      }

      if (interaction.isModalSubmit() && interaction.customId.startsWith('shortcut_modal:')) {
        const commandKey = interaction.customId.split(':')[1];
        const word = interaction.fields.getTextInputValue('shortcut_word').trim();

        if (!word || /\s/.test(word)) {
          return interaction.reply({
            embeds: [createErrorEmbed('تنبيه', 'اكتب كلمة واحدة بدون مسافات لتكون اختصاراً.')],
            ephemeral: true
          });
        }

        const all = readJson(SHORTCUTS_FILE, {});
        if (!all[interaction.guildId]) {
          all[interaction.guildId] = {};
        }

        all[interaction.guildId][word] = commandKey;
        writeJson(SHORTCUTS_FILE, all);

        const label = COMMAND_LABELS[commandKey] || commandKey;
        return interaction.reply({
          embeds: [
            createSuccessEmbed(
              'تم حفظ الاختصار',
              `الاختصار \`${word}\` أصبح مرتبطاً بأمر **${label}** (\`${commandKey}\`).`
            )
          ],
          ephemeral: true
        });
      }

      if (interaction.isButton() && interaction.customId.startsWith('staff_status:')) {
        const status = interaction.customId.split(':')[1];
        const staffCmd = require('../commands/staff');
        const allStaff = readJson(staffCmd.STAFF_FILE, {});
        const guildData = allStaff[interaction.guildId];

        if (!guildData || !Array.isArray(guildData.roles) || guildData.roles.length === 0) {
          return interaction.reply({
            embeds: [createErrorEmbed('تنبيه', 'لم يتم تحديد رتب الإدارة بعد.')],
            ephemeral: true
          });
        }

        const isStaff = guildData.roles.some((rId) => interaction.member.roles.cache.has(rId));
        if (!isStaff) {
          return interaction.reply({
            embeds: [createErrorEmbed('غير مصرح', 'هذه الأزرار مخصصة لأعضاء الإدارة فقط.')],
            ephemeral: true
          });
        }

        if (status === 'busy' || status === 'leave') {
          const modal = new ModalBuilder()
            .setCustomId(`staff_modal:${status}`)
            .setTitle(status === 'busy' ? 'تحديد حالة: مشغول' : 'تحديد حالة: إجازة');

          const noteInput = new TextInputBuilder()
            .setCustomId('staff_note')
            .setLabel('ملاحظة قصيرة أو موعد العودة (اختياري)')
            .setStyle(TextInputStyle.Short)
            .setPlaceholder(status === 'busy' ? 'مثال: أتابع البلاغات' : 'مثال: عودة غداً الساعة 6')
            .setRequired(false);

          modal.addComponents(new ActionRowBuilder().addComponents(noteInput));
          return await interaction.showModal(modal);
        }

        if (!guildData.statuses) guildData.statuses = {};
        if (status === 'offline') {
          delete guildData.statuses[interaction.user.id];
        } else {
          guildData.statuses[interaction.user.id] = {
            status: 'available',
            note: '',
            updatedAt: Date.now()
          };
        }

        allStaff[interaction.guildId] = guildData;
        writeJson(staffCmd.STAFF_FILE, allStaff);

        await interaction.guild.members.fetch().catch(() => {});
        const updatedEmbed = staffCmd.buildStaffPanelEmbed(interaction.guild, guildData);
        await interaction.message
          .edit({ embeds: [updatedEmbed], components: [staffCmd.buildStaffButtons()] })
          .catch(() => {});

        return interaction.reply({
          embeds: [
            createSuccessEmbed(
              'تم التحديث',
              status === 'offline' ? 'تم تسجيل خروجك.' : 'حالتك الآن: **متاح**.'
            )
          ],
          ephemeral: true
        });
      }

      if (interaction.isModalSubmit() && interaction.customId.startsWith('staff_modal:')) {
        const status = interaction.customId.split(':')[1];
        const note = interaction.fields.getTextInputValue('staff_note').trim();
        const staffCmd = require('../commands/staff');
        const allStaff = readJson(staffCmd.STAFF_FILE, {});
        const guildData = allStaff[interaction.guildId];

        if (!guildData) {
          return interaction.reply({
            embeds: [createErrorEmbed('خطأ', 'تعذر العثور على إعدادات الإدارة.')],
            ephemeral: true
          });
        }

        if (!guildData.statuses) guildData.statuses = {};
        guildData.statuses[interaction.user.id] = {
          status,
          note,
          updatedAt: Date.now()
        };

        allStaff[interaction.guildId] = guildData;
        writeJson(staffCmd.STAFF_FILE, allStaff);

        await interaction.guild.members.fetch().catch(() => {});
        if (guildData.panel?.channelId && guildData.panel?.messageId) {
          const ch = await interaction.guild.channels.fetch(guildData.panel.channelId).catch(() => null);
          const panelMsg = ch ? await ch.messages.fetch(guildData.panel.messageId).catch(() => null) : null;
          if (panelMsg) {
            const updatedEmbed = staffCmd.buildStaffPanelEmbed(interaction.guild, guildData);
            await panelMsg
              .edit({ embeds: [updatedEmbed], components: [staffCmd.buildStaffButtons()] })
              .catch(() => {});
          }
        }

        const label = status === 'busy' ? 'مشغول' : 'إجازة';
        return interaction.reply({
          embeds: [
            createSuccessEmbed(
              'تم التحديث',
              `حالتك الآن: **${label}**${note ? `\nالملاحظة: ${note}` : ''}`
            )
          ],
          ephemeral: true
        });
      }

      if (interaction.isButton() && interaction.customId.startsWith('whisper_read:')) {
        const whisperId = interaction.customId.split(':')[1];
        const whisperCmd = require('../commands/whisper');
        const allWhispers = readJson(whisperCmd.WHISPERS_FILE, {});
        const entry = allWhispers[whisperId];

        if (!entry) {
          return interaction.reply({
            embeds: [createErrorEmbed('غير متوفرة', 'هذه الهمسة غير موجودة أو انتهت صلاحيتها.')],
            ephemeral: true
          });
        }

        const isAllowed =
          interaction.user.id === entry.targetId || interaction.user.id === entry.senderId;

        if (!isAllowed) {
          return interaction.reply({
            embeds: [createErrorEmbed('خصوصية', 'هذه الهمسة ليست مخصصة لك.')],
            ephemeral: true
          });
        }

        const senderLine = entry.anonymous ? '**مجهول**' : `<@${entry.senderId}>`;
        const timeText = `<t:${Math.floor(entry.createdAt / 1000)}:R>`;

        return interaction.reply({
          embeds: [
            createInfoEmbed(
              'محتوى الهمسة السرية',
              `${entry.content}\n\nالمرسل: ${senderLine} • ${timeText}`
            )
          ],
          ephemeral: true
        });
      }

      if (interaction.isButton() && interaction.customId.startsWith('sug_vote:')) {
        const [, id, voteType] = interaction.customId.split(':');
        const allSuggest = readJson(SUGGEST_FILE, {});
        const item = allSuggest[interaction.guildId]?.items?.[id];

        if (!item) {
          return interaction.reply({
            embeds: [createErrorEmbed('غير متوفر', 'تعذر العثور على بيانات هذا الاقتراح.')],
            ephemeral: true
          });
        }

        const userId = interaction.user.id;
        item.upvotes = Array.isArray(item.upvotes) ? item.upvotes : [];
        item.downvotes = Array.isArray(item.downvotes) ? item.downvotes : [];

        const hadUp = item.upvotes.includes(userId);
        const hadDown = item.downvotes.includes(userId);

        item.upvotes = item.upvotes.filter((u) => u !== userId);
        item.downvotes = item.downvotes.filter((u) => u !== userId);

        if (voteType === 'up' && !hadUp) {
          item.upvotes.push(userId);
        } else if (voteType === 'down' && !hadDown) {
          item.downvotes.push(userId);
        }

        allSuggest[interaction.guildId].items[id] = item;
        writeJson(SUGGEST_FILE, allSuggest);

        const row = new ActionRowBuilder().addComponents(
          new ButtonBuilder()
            .setCustomId(`sug_vote:${id}:up`)
            .setLabel(`موافق (${item.upvotes.length})`)
            .setStyle(ButtonStyle.Success),
          new ButtonBuilder()
            .setCustomId(`sug_vote:${id}:down`)
            .setLabel(`معترض (${item.downvotes.length})`)
            .setStyle(ButtonStyle.Danger)
        );

        await interaction.update({ components: [row] });
        return;
      }

      if (interaction.isModalSubmit() && interaction.customId.startsWith('apply_setup_modal:')) {
        const [, setupId, pageStr] = interaction.customId.split(':');
        const page = Number(pageStr);
        const allData = readJson(applyCmd.APPLY_FILE, {});
        const guildData = allData[interaction.guildId];
        const draft = guildData?.setupDrafts?.[setupId];

        if (!draft) {
          return interaction.reply({
            embeds: [createErrorEmbed('انتهت الجلسة', 'تعذر العثور على مسودة التسطيب، أعد تشغيل /apply-setup.')],
            ephemeral: true
          });
        }

        const startIdx = page * applyCmd.QUESTIONS_PER_PAGE;
        const count = Math.min(applyCmd.QUESTIONS_PER_PAGE, draft.totalQuestions - startIdx);

        for (let i = 0; i < count; i++) {
          const qText = interaction.fields.getTextInputValue(`q_${i}`).trim();
          draft.questions[startIdx + i] = qText;
        }

        const nextStart = startIdx + count;
        writeJson(applyCmd.APPLY_FILE, allData);

        if (nextStart < draft.totalQuestions) {
          const nextPage = page + 1;
          const nextCount = Math.min(applyCmd.QUESTIONS_PER_PAGE, draft.totalQuestions - nextStart);
          const row = new ActionRowBuilder().addComponents(
            new ButtonBuilder()
              .setCustomId(`apply_setup_next:${setupId}:${nextPage}`)
              .setLabel(`متابعة إدخال الأسئلة (${nextStart + 1} - ${nextStart + nextCount})`)
              .setStyle(ButtonStyle.Primary)
          );

          return interaction.reply({
            embeds: [
              createInfoEmbed(
                'إكمال إعداد الأسئلة',
                `تم حفظ ${nextStart} من أصل ${draft.totalQuestions} سؤال. اضغط الزر للمتابعة.`
              )
            ],
            components: [row],
            ephemeral: true
          });
        }

        const panelChannel = await interaction.guild.channels.fetch(draft.panelChannelId).catch(() => null);
        if (!panelChannel) {
          return interaction.reply({
            embeds: [createErrorEmbed('خطأ', 'تعذر الوصول إلى روم اللوحة.')],
            ephemeral: true
          });
        }

        const config = {
          title: draft.title,
          description: draft.description,
          image: draft.image,
          acceptRoleId: draft.acceptRoleId,
          panelChannelId: draft.panelChannelId,
          logChannelId: draft.logChannelId,
          questions: draft.questions,
          isOpen: true,
          panelMessageId: null
        };

        const sentPanel = await panelChannel.send({
          embeds: [applyCmd.buildPanelEmbed(config)],
          components: [applyCmd.buildPanelButtons(true)]
        });

        config.panelMessageId = sentPanel.id;
        guildData.config = config;
        delete guildData.setupDrafts[setupId];
        allData[interaction.guildId] = guildData;
        writeJson(applyCmd.APPLY_FILE, allData);

        return interaction.reply({
          embeds: [
            createSuccessEmbed(
              'تم نشر لوحة التقديم',
              `تم إعداد **${config.title}** بـ **${config.questions.length}** سؤال ونشرها في ${panelChannel}.`
            )
          ],
          ephemeral: true
        });
      }
      if (interaction.isButton() && interaction.customId.startsWith('apply_setup_next:')) {
        const [, setupId, pageStr] = interaction.customId.split(':');
        const page = Number(pageStr);
        const allData = readJson(applyCmd.APPLY_FILE, {});
        const draft = allData[interaction.guildId]?.setupDrafts?.[setupId];

        if (!draft) {
          return interaction.reply({
            embeds: [createErrorEmbed('انتهت الجلسة', 'مسودة التسطيب غير متوفرة.')],
            ephemeral: true
          });
        }

        const startIdx = page * applyCmd.QUESTIONS_PER_PAGE;
        const count = Math.min(applyCmd.QUESTIONS_PER_PAGE, draft.totalQuestions - startIdx);
        const modal = applyCmd.buildQuestionsModal(
          `apply_setup_modal:${setupId}:${page}`,
          `إعداد الأسئلة (${startIdx + 1} - ${startIdx + count})`,
          Array.from({ length: count }),
          startIdx,
          true
        );

        return await interaction.showModal(modal);
      }

      if (interaction.isButton() && interaction.customId === 'apply_start') {
        const allData = readJson(applyCmd.APPLY_FILE, {});
        const guildData = allData[interaction.guildId];
        const config = guildData?.config;

        if (!config || !config.isOpen) {
          return interaction.reply({
            embeds: [createErrorEmbed('مغلق', 'التقديم مغلق حالياً.')],
            ephemeral: true
          });
        }

        const items = guildData.items || {};
        const hasPending = Object.values(items).some(
          (app) => app.userId === interaction.user.id && app.status === 'pending'
        );
        if (hasPending) {
          return interaction.reply({
            embeds: [createErrorEmbed('طلب قيد المراجعة', 'لديك تقديم سابق لم يُبتّ فيه بعد.')],
            ephemeral: true
          });
        }

        if (!guildData.drafts) guildData.drafts = {};
        guildData.drafts[interaction.user.id] = {
          answers: [],
          updatedAt: Date.now()
        };
        writeJson(applyCmd.APPLY_FILE, allData);

        const slice = config.questions.slice(0, applyCmd.QUESTIONS_PER_PAGE);
        const modal = applyCmd.buildQuestionsModal(
          'apply_user_modal:0',
          config.title,
          slice,
          0,
          false
        );

        return await interaction.showModal(modal);
      }

      if (interaction.isModalSubmit() && interaction.customId.startsWith('apply_user_modal:')) {
        const page = Number(interaction.customId.split(':')[1]);
        const allData = readJson(applyCmd.APPLY_FILE, {});
        const guildData = allData[interaction.guildId];
        const config = guildData?.config;

        if (!config || !guildData?.drafts?.[interaction.user.id]) {
          return interaction.reply({
            embeds: [createErrorEmbed('انتهت الجلسة', 'أعد الضغط على زر بدء التقديم.')],
            ephemeral: true
          });
        }

        const draft = guildData.drafts[interaction.user.id];
        const startIdx = page * applyCmd.QUESTIONS_PER_PAGE;
        const slice = config.questions.slice(startIdx, startIdx + applyCmd.QUESTIONS_PER_PAGE);

        for (let i = 0; i < slice.length; i++) {
          draft.answers[startIdx + i] = interaction.fields.getTextInputValue(`q_${i}`).trim();
        }

        const nextStart = startIdx + slice.length;
        writeJson(applyCmd.APPLY_FILE, allData);

        if (nextStart < config.questions.length) {
          const nextPage = page + 1;
          const row = new ActionRowBuilder().addComponents(
            new ButtonBuilder()
              .setCustomId(`apply_user_next:${nextPage}`)
              .setLabel(`متابعة الأسئلة (صفحة ${nextPage + 1})`)
              .setStyle(ButtonStyle.Primary)
          );

          return interaction.reply({
            embeds: [
              createInfoEmbed(
                'إكمال التقديم',
                `تم حفظ ${nextStart} من أصل ${config.questions.length} إجابة. اضغط الزر لإكمال باقي الأسئلة.`
              )
            ],
            components: [row],
            ephemeral: true
          });
        }

        const appId = crypto.randomBytes(4).toString('hex');
        const logChannel = await interaction.guild.channels.fetch(config.logChannelId).catch(() => null);
        if (!logChannel) {
          return interaction.reply({
            embeds: [createErrorEmbed('خطأ', 'تعذر الوصول إلى لوق التقديم.')],
            ephemeral: true
          });
        }

        const qaLines = config.questions.map(
          (q, idx) => `**${idx + 1}. ${q}**\n${draft.answers[idx] || '—'}`
        );

        const logEmbed = createInfoEmbed(
          `تقديم جديد — ${config.title}`,
          `**المتقدم:** ${interaction.user} (\`${interaction.user.id}\`)\n**الحالة:** قيد المراجعة\n\n${qaLines.join('\n\n')}`.slice(0, 4000)
        );

        const logMessage = await logChannel.send({
          embeds: [logEmbed],
          components: [applyCmd.buildReviewButtons(appId, false)]
        });

        if (!guildData.items) guildData.items = {};
        guildData.items[appId] = {
          userId: interaction.user.id,
          status: 'pending',
          answers: draft.answers,
          logChannelId: logChannel.id,
          logMessageId: logMessage.id,
          createdAt: Date.now()
        };
        delete guildData.drafts[interaction.user.id];
        allData[interaction.guildId] = guildData;
        writeJson(applyCmd.APPLY_FILE, allData);

        return interaction.reply({
          embeds: [
            createSuccessEmbed(
              'تم إرسال تقديمك',
              'تم إرسال طلبك إلى الإدارة بنجاح وسيتم إشعارك بالنتيجة.'
            )
          ],
          ephemeral: true
        });
      }

      if (interaction.isButton() && interaction.customId.startsWith('apply_user_next:')) {
        const page = Number(interaction.customId.split(':')[1]);
        const allData = readJson(applyCmd.APPLY_FILE, {});
        const config = allData[interaction.guildId]?.config;

        if (!config) {
          return interaction.reply({
            embeds: [createErrorEmbed('غير متاح', 'إعدادات التقديم غير موجودة.')],
            ephemeral: true
          });
        }

        const startIdx = page * applyCmd.QUESTIONS_PER_PAGE;
        const slice = config.questions.slice(startIdx, startIdx + applyCmd.QUESTIONS_PER_PAGE);
        const modal = applyCmd.buildQuestionsModal(
          `apply_user_modal:${page}`,
          config.title,
          slice,
          startIdx,
          false
        );

        return await interaction.showModal(modal);
      }

      if (interaction.isButton() && interaction.customId.startsWith('apply_review:')) {
        const [, appId, action] = interaction.customId.split(':');
        const allData = readJson(applyCmd.APPLY_FILE, {});
        const guildData = allData[interaction.guildId];
        const app = guildData?.items?.[appId];
        const config = guildData?.config;

        if (!app || !config) {
          return interaction.reply({
            embeds: [createErrorEmbed('غير موجود', 'تعذر العثور على بيانات هذا التقديم.')],
            ephemeral: true
          });
        }

        if (app.status !== 'pending') {
          return interaction.reply({
            embeds: [createErrorEmbed('تم البتّ مسبقاً', 'تمت مراجعة هذا الطلب من قبل.')],
            ephemeral: true
          });
        }

        if (action === 'reject') {
          const modal = new ModalBuilder()
            .setCustomId(`apply_reject_modal:${appId}`)
            .setTitle('سبب رفض التقديم');

          const reasonInput = new TextInputBuilder()
            .setCustomId('reject_reason')
            .setLabel('اكتب سبب الرفض (اختياري)')
            .setStyle(TextInputStyle.Paragraph)
            .setPlaceholder('مثال: عدم استيفاء شروط التفرغ حالياً')
            .setRequired(false);

          modal.addComponents(new ActionRowBuilder().addComponents(reasonInput));
          return await interaction.showModal(modal);
        }

        app.status = 'approved';
        app.reviewedBy = interaction.user.id;
        app.reviewedAt = Date.now();
        guildData.items[appId] = app;
        allData[interaction.guildId] = guildData;
        writeJson(applyCmd.APPLY_FILE, allData);

        let roleNote = '';
        if (config.acceptRoleId) {
          const member = await interaction.guild.members.fetch(app.userId).catch(() => null);
          if (member) {
            const added = await member.roles.add(config.acceptRoleId).catch(() => null);
            roleNote = added
              ? `\n**الرتبة الممنوحة:** <@&${config.acceptRoleId}>`
              : '\n**تنبيه:** تعذر إعطاء الرتبة (تحقق من ترتيب رتبة البوت).';
          }
        }

        const qaLines = config.questions.map(
          (q, idx) => `**${idx + 1}. ${q}**\n${app.answers[idx] || '—'}`
        );

        const updatedEmbed = createSuccessEmbed(
          `تم القبول — ${config.title}`,
          `**المتقدم:** <@${app.userId}> (\`${app.userId}\`)\n**الحالة:** مقبول بواسطة ${interaction.user}${roleNote}\n\n${qaLines.join('\n\n')}`.slice(0, 4000)
        );

        await interaction.message.edit({
          embeds: [updatedEmbed],
          components: [applyCmd.buildReviewButtons(appId, true)]
        });

        const applicant = await client.users.fetch(app.userId).catch(() => null);
        if (applicant) {
          await applicant
            .send({
              embeds: [
                createSuccessEmbed(
                  `مبروك! تم قبولك في ${config.title}`,
                  `تم قبول طلبك في سيرفر **${interaction.guild.name}**.`
                )
              ]
            })
            .catch(() => {});
        }

        return interaction.reply({
          embeds: [createSuccessEmbed('تم القبول', `تم قبول تقديم <@${app.userId}> بنجاح.`)],
          ephemeral: true
        });
      }

      if (interaction.isModalSubmit() && interaction.customId.startsWith('apply_reject_modal:')) {
        const appId = interaction.customId.split(':')[1];
        const reason = interaction.fields.getTextInputValue('reject_reason').trim() || 'لم يتم تحديد سبب.';

        const allData = readJson(applyCmd.APPLY_FILE, {});
        const guildData = allData[interaction.guildId];
        const app = guildData?.items?.[appId];
        const config = guildData?.config;

        if (!app || !config) {
          return interaction.reply({
            embeds: [createErrorEmbed('غير موجود', 'تعذر العثور على بيانات هذا التقديم.')],
            ephemeral: true
          });
        }

        app.status = 'rejected';
        app.rejectReason = reason;
        app.reviewedBy = interaction.user.id;
        app.reviewedAt = Date.now();
        guildData.items[appId] = app;
        allData[interaction.guildId] = guildData;
        writeJson(applyCmd.APPLY_FILE, allData);

        const qaLines = config.questions.map(
          (q, idx) => `**${idx + 1}. ${q}**\n${app.answers[idx] || '—'}`
        );

        const logChannel = await interaction.guild.channels.fetch(app.logChannelId).catch(() => null);
        const logMsg = logChannel
          ? await logChannel.messages.fetch(app.logMessageId).catch(() => null)
          : null;

        if (logMsg) {
          const updatedEmbed = createErrorEmbed(
            `تم الرفض — ${config.title}`,
            `**المتقدم:** <@${app.userId}> (\`${app.userId}\`)\n**الحالة:** مرفوض بواسطة ${interaction.user}\n**السبب:** ${reason}\n\n${qaLines.join('\n\n')}`.slice(0, 4000)
          );
          await logMsg.edit({
            embeds: [updatedEmbed],
            components: [applyCmd.buildReviewButtons(appId, true)]
          });
        }

        const applicant = await client.users.fetch(app.userId).catch(() => null);
        if (applicant) {
          await applicant
            .send({
              embeds: [
                createErrorEmbed(
                  `نعتذر، تم رفض تقديمك في ${config.title}`,
                  `سيرفر **${interaction.guild.name}**\n**السبب:** ${reason}`
                )
              ]
            })
            .catch(() => {});
        }

        return interaction.reply({
          embeds: [createSuccessEmbed('تم الرفض', `تم رفض تقديم <@${app.userId}> وإشعاره بالسبب.`)],
          ephemeral: true
        });
      }
    } catch (error) {
      console.error('InteractionCreate error:', error);
      const payload = {
        embeds: [createErrorEmbed('خطأ غير متوقع', 'حدث خطأ أثناء تنفيذ التفاعل.')],
        ephemeral: true
      };
      if (interaction.replied || interaction.deferred) {
        await interaction.followUp(payload).catch(() => {});
      } else {
        await interaction.reply(payload).catch(() => {});
      }
    }
  }
};
