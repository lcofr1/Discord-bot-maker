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
const { readJson, writeJson } = require('../utils/jsonManager');
const { createSuccessEmbed, createErrorEmbed, createInfoEmbed } = require('../utils/embeds');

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
      // 1) أوامر السلاش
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

      // 2) أزرار تعيين الاختصارات (12 أمر)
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

      // 3) حفظ الاختصار من الـ Modal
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

      // 4) أزرار حالة الإدارة (Staff Status)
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

      // 5) حفظ ملاحظة الحالة من الـ Modal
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

      // 6) زر قراءة الهمسة السرية (Whisper)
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

      // 7) أزرار التصويت على الاقتراح (موافق / معترض)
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
