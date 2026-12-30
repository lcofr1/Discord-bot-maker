const {
  SlashCommandBuilder,
  PermissionFlagsBits,
  ActionRowBuilder,
  StringSelectMenuBuilder,
  ButtonBuilder,
  ButtonStyle
} = require('discord.js');
const fs = require('fs');
const path = require('path');
const {
  createInfoEmbed,
  createSuccessEmbed,
  createErrorEmbed
} = require('../utils/embeds');

const DATA_PATH = path.resolve(process.cwd(), 'data', 'role_menus.json');
const MAX_SLOTS = 20;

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

function getGuildMenus(guildId) {
  const data = loadJson(DATA_PATH, {});
  if (!data[guildId]) {
    data[guildId] = {};
    saveJson(DATA_PATH, data);
  }
  return data[guildId];
}

function updateGuildMenus(guildId, updater) {
  const data = loadJson(DATA_PATH, {});
  if (!data[guildId]) data[guildId] = {};
  updater(data[guildId]);
  saveJson(DATA_PATH, data);
  return data[guildId];
}

function buildMenuEmbed(guildName, menuKey, menu) {
  const lines = [];
  if (menu.description) lines.push(menu.description);

  const activeSlots = Object.entries(menu.slots || {})
    .map(([num, slot]) => ({ num: Number(num), ...slot }))
    .filter((s) => s.roleId)
    .sort((a, b) => a.num - b.num);

  if (activeSlots.length) {
    lines.push(
      '',
      activeSlots.map((s) => `**${s.num}.** ${s.label || `<@&${s.roleId}>`} — <@&${s.roleId}>`).join('\n')
    );
  } else {
    lines.push('', 'لم يتم ربط أي رتبة بعد. استخدم `/rolemenu set`.');
  }

  const embed = createInfoEmbed(
    menu.title || `${guildName} • ${menuKey}`,
    lines.join('\n').slice(0, 4000)
  );

  if (menu.imageUrl) {
    embed.setImage(menu.imageUrl);
  }

  embed.setFooter({
    text: `${guildName} • ${menu.mode === 'exclusive' ? 'اختيار واحد' : 'متعدد'} • حد أقصى: ${menu.maxValues || 1}`
  });

  return embed;
}

function buildMenuComponents(menuKey, menu) {
  const activeSlots = Object.entries(menu.slots || {})
    .map(([num, slot]) => ({ num: Number(num), ...slot }))
    .filter((s) => s.roleId)
    .sort((a, b) => a.num - b.num);

  if (!activeSlots.length) return [];

  const maxAllowed = Math.min(menu.maxValues || 1, activeSlots.length);
  const select = new StringSelectMenuBuilder()
    .setCustomId(`rolemenu_select_${menuKey}`)
    .setPlaceholder(menu.placeholder || 'اختر الرتب المناسبة (1 - 20)')
    .setMinValues(1)
    .setMaxValues(menu.mode === 'exclusive' ? 1 : maxAllowed)
    .addOptions(
      activeSlots.map((s) => ({
        label: `${s.num}. ${s.label || `رتبة ${s.num}`}`.slice(0, 100),
        value: String(s.num),
        description: (s.description || `ربط رتبة رقم ${s.num}`).slice(0, 100)
      }))
    );

  const clearBtn = new ButtonBuilder()
    .setCustomId(`rolemenu_clear_${menuKey}`)
    .setLabel('إزالة رتب القائمة')
    .setStyle(ButtonStyle.Secondary);

  return [
    new ActionRowBuilder().addComponents(select),
    new ActionRowBuilder().addComponents(clearBtn)
  ];
}

module.exports = {
  data: new SlashCommandBuilder()
    .setName('rolemenu')
    .setDescription('نظام منيو الرولات التلقائي (1 إلى 20 خانة + لوحات متعددة)')
    .setDefaultMemberPermissions(PermissionFlagsBits.ManageRoles)
    .addSubcommand((sub) =>
      sub
        .setName('create')
        .setDescription('إنشاء أو تحديث إعدادات لوحة منيو جديدة')
        .addStringOption((opt) =>
          opt.setName('key').setDescription('اسم تعريفي للوحة (مثلاً colors أو pings)').setRequired(true)
        )
        .addStringOption((opt) =>
          opt.setName('title').setDescription('عنوان اللوحة').setRequired(true)
        )
        .addStringOption((opt) =>
          opt.setName('description').setDescription('وصف اللوحة').setRequired(false)
        )
        .addStringOption((opt) =>
          opt
            .setName('mode')
            .setDescription('نوع الاختيار')
            .setRequired(false)
            .addChoices(
              { name: 'تبديل/متعدد (toggle)', value: 'toggle' },
              { name: 'حصري/لون واحد (exclusive)', value: 'exclusive' }
            )
        )
        .addIntegerOption((opt) =>
          opt
            .setName('max_values')
            .setDescription('أقصى عدد رولات يختاره العضو (1 إلى 20)')
            .setRequired(false)
            .setMinValue(1)
            .setMaxValue(MAX_SLOTS)
        )
        .addStringOption((opt) =>
          opt.setName('image_url').setDescription('رابط صورة/بنر اختياري للوحة').setRequired(false)
        )
    )
    .addSubcommand((sub) =>
      sub
        .setName('set')
        .setDescription('ربط خانة (1 إلى 20) برتبة داخل لوحة')
        .addStringOption((opt) =>
          opt.setName('key').setDescription('اسم اللوحة').setRequired(true)
        )
        .addIntegerOption((opt) =>
          opt
            .setName('slot')
            .setDescription('رقم الخانة من 1 إلى 20')
            .setRequired(true)
            .setMinValue(1)
            .setMaxValue(MAX_SLOTS)
        )
        .addRoleOption((opt) =>
          opt.setName('role').setDescription('الرتبة المربوطة بالخانة').setRequired(true)
        )
        .addStringOption((opt) =>
          opt.setName('label').setDescription('اسم يظهر في المنيو (اختياري)').setRequired(false)
        )
        .addStringOption((opt) =>
          opt.setName('description').setDescription('وصف قصير للخانة (اختياري)').setRequired(false)
        )
    )
    .addSubcommand((sub) =>
      sub
        .setName('remove')
        .setDescription('تفريغ خانة معينة من لوحة')
        .addStringOption((opt) => opt.setName('key').setDescription('اسم اللوحة').setRequired(true))
        .addIntegerOption((opt) =>
          opt
            .setName('slot')
            .setDescription('رقم الخانة (1 إلى 20)')
            .setRequired(true)
            .setMinValue(1)
            .setMaxValue(MAX_SLOTS)
        )
    )
    .addSubcommand((sub) =>
      sub
        .setName('send')
        .setDescription('إرسال أو تحديث لوحة المنيو في القناة الحالية')
        .addStringOption((opt) => opt.setName('key').setDescription('اسم اللوحة').setRequired(true))
    )
    .addSubcommand((sub) =>
      sub.setName('list').setDescription('عرض جميع اللوحات والخانات المربوطة')
    ),

  async execute(interaction) {
    const sub = interaction.options.getSubcommand();
    const guildId = interaction.guild.id;

    if (sub === 'create') {
      const key = interaction.options.getString('key').trim().toLowerCase();
      const title = interaction.options.getString('title').trim();
      const description = interaction.options.getString('description')?.trim() || '';
      const mode = interaction.options.getString('mode') || 'toggle';
      const maxValues = interaction.options.getInteger('max_values') || (mode === 'exclusive' ? 1 : 5);
      const imageUrl = interaction.options.getString('image_url')?.trim() || null;

      updateGuildMenus(guildId, (menus) => {
        const existing = menus[key] || { slots: {} };
        menus[key] = {
          ...existing,
          title,
          description,
          mode,
          maxValues: mode === 'exclusive' ? 1 : maxValues,
          imageUrl
        };
      });

      return interaction.reply({
        embeds: [
          createSuccessEmbed(
            'تم حفظ اللوحة',
            `**المفتاح:** \`${key}\`\n**الوضع:** ${mode === 'exclusive' ? 'حصري (1)' : `متعدد (حتى ${maxValues})`}`
          )
        ],
        ephemeral: true
      });
    }

    if (sub === 'set') {
      const key = interaction.options.getString('key').trim().toLowerCase();
      const slot = interaction.options.getInteger('slot');
      const role = interaction.options.getRole('role');
      const label = interaction.options.getString('label')?.trim() || role.name;
      const description = interaction.options.getString('description')?.trim() || '';

      const menus = getGuildMenus(guildId);
      if (!menus[key]) {
        return interaction.reply({
          embeds: [createErrorEmbed('لوحة غير موجودة', `أنشئ اللوحة أولاً عبر \`/rolemenu create\`.`)],
          ephemeral: true
        });
      }

      const botMember = interaction.guild.members.me;
      if (botMember && role.position >= botMember.roles.highest.position) {
        return interaction.reply({
          embeds: [
            createErrorEmbed('ترتيب الرتبة', 'رتبة البوت يجب أن تكون أعلى من الرتبة المختارة.')
          ],
          ephemeral: true
        });
      }

      updateGuildMenus(guildId, (m) => {
        m[key].slots = m[key].slots || {};
        m[key].slots[slot] = { roleId: role.id, label, description };
      });

      return interaction.reply({
        embeds: [
          createSuccessEmbed('تم ربط الخانة', `اللوحة \`${key}\` • خانة **${slot}** ← ${role}`)
        ],
        ephemeral: true
      });
    }

    if (sub === 'remove') {
      const key = interaction.options.getString('key').trim().toLowerCase();
      const slot = interaction.options.getInteger('slot');
      const menus = getGuildMenus(guildId);

      if (!menus[key]?.slots?.[slot]) {
        return interaction.reply({
          embeds: [createErrorEmbed('غير موجود', 'هذه الخانة غير مربوطة برتبة.')],
          ephemeral: true
        });
      }

      updateGuildMenus(guildId, (m) => {
        delete m[key].slots[slot];
      });

      return interaction.reply({
        embeds: [createSuccessEmbed('تم التفريغ', `تمت إزالة الخانة **${slot}** من \`${key}\`.`)],
        ephemeral: true
      });
    }

    if (sub === 'send') {
      const key = interaction.options.getString('key').trim().toLowerCase();
      const menus = getGuildMenus(guildId);
      const menu = menus[key];

      if (!menu) {
        return interaction.reply({
          embeds: [createErrorEmbed('لوحة غير موجودة', `لا توجد لوحة باسم \`${key}\`.`)],
          ephemeral: true
        });
      }

      const components = buildMenuComponents(key, menu);
      if (!components.length) {
        return interaction.reply({
          embeds: [createErrorEmbed('لا توجد رتب', 'اربط خانة واحدة على الأقل عبر `/rolemenu set`.')],
          ephemeral: true
        });
      }

      const msg = await interaction.channel.send({
        embeds: [buildMenuEmbed(interaction.guild.name, key, menu)],
        components
      });

      updateGuildMenus(guildId, (m) => {
        m[key].channelId = interaction.channel.id;
        m[key].messageId = msg.id;
      });

      return interaction.reply({
        embeds: [createSuccessEmbed('تم الإرسال', `تم إرسال لوحة \`${key}\` بنجاح.`)],
        ephemeral: true
      });
    }

    if (sub === 'list') {
      const menus = getGuildMenus(guildId);
      const keys = Object.keys(menus);
      if (!keys.length) {
        return interaction.reply({
          embeds: [createInfoEmbed('لوحات الرولات', 'لا توجد لوحات محفوظة حالياً.')],
          ephemeral: true
        });
      }

      const summary = keys
        .map((k) => {
          const count = Object.values(menus[k].slots || {}).filter((s) => s?.roleId).length;
          return `• \`${k}\` — **${menus[k].title}** (${count}/${MAX_SLOTS} خانة • ${menus[k].mode})`;
        })
        .join('\n');

      return interaction.reply({
        embeds: [createInfoEmbed('لوحات الرولات', summary)],
        ephemeral: true
      });
    }
  },
  async handleComponent(interaction) {
    if (interaction.isStringSelectMenu() && interaction.customId.startsWith('rolemenu_select_')) {
      const menuKey = interaction.customId.replace('rolemenu_select_', '');
      const menus = getGuildMenus(interaction.guild.id);
      const menu = menus[menuKey];

      if (!menu) {
        return interaction.reply({
          embeds: [createErrorEmbed('خطأ', 'هذه اللوحة غير متوفرة حالياً.')],
          ephemeral: true
        });
      }

      const slots = menu.slots || {};
      const selectedRoleIds = interaction.values
        .map((numStr) => slots[Number(numStr)]?.roleId)
        .filter(Boolean);

      const allMenuRoleIds = Object.values(slots)
        .map((s) => s?.roleId)
        .filter(Boolean);

      const member = interaction.member;
      const added = [];
      const removed = [];

      try {
        if (menu.mode === 'exclusive') {
          const targetRoleId = selectedRoleIds[0];
          const toRemove = allMenuRoleIds.filter((id) => id !== targetRoleId && member.roles.cache.has(id));
          if (toRemove.length) {
            await member.roles.remove(toRemove);
            removed.push(...toRemove);
          }
          if (targetRoleId && !member.roles.cache.has(targetRoleId)) {
            await member.roles.add(targetRoleId);
            added.push(targetRoleId);
          }
        } else {
          const toAdd = selectedRoleIds.filter((id) => !member.roles.cache.has(id));
          const toRemove = selectedRoleIds.filter((id) => member.roles.cache.has(id));

          if (toAdd.length) {
            await member.roles.add(toAdd);
            added.push(...toAdd);
          }
          if (toRemove.length) {
            await member.roles.remove(toRemove);
            removed.push(...toRemove);
          }
        }
      } catch {
        return interaction.reply({
          embeds: [
            createErrorEmbed(
              'تعذر التحديث',
              'تأكد من صلاحية Manage Roles ومن أن رتبة البوت أعلى من الرولات.'
            )
          ],
          ephemeral: true
        });
      }

      const parts = [];
      if (added.length) parts.push(`**تمت الإضافة:** ${added.map((id) => `<@&${id}>`).join(', ')}`);
      if (removed.length) parts.push(`**تمت الإزالة:** ${removed.map((id) => `<@&${id}>`).join(', ')}`);
      if (!parts.length) parts.push('لم تتغير أي رتبة.');

      return interaction.reply({
        embeds: [createSuccessEmbed('تحديث الرولات', parts.join('\n'))],
        ephemeral: true
      });
    }

    if (interaction.isButton() && interaction.customId.startsWith('rolemenu_clear_')) {
      const menuKey = interaction.customId.replace('rolemenu_clear_', '');
      const menus = getGuildMenus(interaction.guild.id);
      const menu = menus[menuKey];

      if (!menu) {
        return interaction.reply({
          embeds: [createErrorEmbed('خطأ', 'هذه اللوحة غير متوفرة حالياً.')],
          ephemeral: true
        });
      }

      const allMenuRoleIds = Object.values(menu.slots || {})
        .map((s) => s?.roleId)
        .filter(Boolean);
      const owned = allMenuRoleIds.filter((id) => interaction.member.roles.cache.has(id));

      if (owned.length) {
        await interaction.member.roles.remove(owned).catch(() => {});
      }

      return interaction.reply({
        embeds: [
          createSuccessEmbed(
            'تم التنظيف',
            owned.length ? `تمت إزالة: ${owned.map((id) => `<@&${id}>`).join(', ')}` : 'لا تملك أي رتبة من هذه القائمة.'
          )
        ],
        ephemeral: true
      });
    }

    return false;
  }
};
