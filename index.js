const {
  Client,
  GatewayIntentBits,
  PermissionFlagsBits,
  ChannelType,
} = require('discord.js');
const { registerDashboard } = require('./dashboard');

const client = new Client({
  intents: [
    GatewayIntentBits.Guilds,
    GatewayIntentBits.GuildMembers,
    GatewayIntentBits.GuildMessages,
    GatewayIntentBits.MessageContent,
    GatewayIntentBits.GuildVoiceStates,
  ],
});

const state = {
  guildConfigs: {},
};

function parseDurationMs(input) {
  if (!input) return null;
  const cleaned = String(input).trim().toLowerCase();
  const match = cleaned.match(
    /^(\d+)\s*(s|sec|ث|ثانية|ثواني|m|min|د|دقيقة|دقائق|h|hr|س|ساعة|ساعات|d|day|ي|يوم|أيام)?$/
  );
  if (!match) return null;

  const amount = Number(match[1]);
  if (!Number.isFinite(amount) || amount <= 0) return null;

  const unit = match[2] || 'm';
  let mult = 60 * 1000;
  if (['s', 'sec', 'ث', 'ثانية', 'ثواني'].includes(unit)) mult = 1000;
  else if (['m', 'min', 'د', 'دقيقة', 'دقائق'].includes(unit)) mult = 60 * 1000;
  else if (['h', 'hr', 'س', 'ساعة', 'ساعات'].includes(unit)) mult = 60 * 60 * 1000;
  else if (['d', 'day', 'ي', 'يوم', 'أيام'].includes(unit)) mult = 24 * 60 * 60 * 1000;

  const total = amount * mult;
  const maxMs = 28 * 24 * 60 * 60 * 1000;
  return total <= maxMs ? total : null;
}

function formatDurationAr(ms) {
  const sec = Math.round(ms / 1000);
  if (sec < 60) return `${sec} ثانية`;
  const min = Math.round(sec / 60);
  if (min < 60) return `${min} دقيقة`;
  const hr = Math.round(min / 60);
  if (hr < 24) return `${hr} ساعة`;
  const day = Math.round(hr / 24);
  return `${day} يوم`;
}

async function resolveMember(message, rawArgs) {
  if (message.mentions?.members?.first()) {
    return message.mentions.members.first();
  }
  const m = String(rawArgs || '').match(/\b(\d{17,20})\b/);
  if (!m) return null;
  return message.guild.members.fetch(m[1]).catch(() => null);
}

client.on('messageCreate', async (message) => {
  if (message.author.bot || !message.guild || !message.member) return;

  const content = message.content.trim();
  if (!content) return;

  const parts = content.split(/\s+/);
  const cmd = parts[0].toLowerCase();
  const restText = content.slice(parts[0].length).trim();

  // 1) فك التايم (قبل فك الروم تماماً)
  if (
    content.toLowerCase().startsWith('فك التايم') ||
    content.toLowerCase().startsWith('فك تايم')
  ) {
    const canMod =
      message.member.permissions.has(PermissionFlagsBits.ModerateMembers) ||
      message.member.permissions.has(PermissionFlagsBits.Administrator);
    if (!canMod) return message.reply('❌ لا تملك صلاحية فك التايم.');

    const args = content.replace(/^(فك التايم|فك تايم)\s*/i, '');
    const target = await resolveMember(message, args);
    if (!target) return message.reply('❌ منشن العضو أو اكتب الآيدي الخاص به لفك التايم.');
    if (!target.moderatable) return message.reply('❌ لا أستطيع فك التايم عن هذا العضو بسبب ترتيب الرتب.');

    await target.timeout(null, `فك تايم بواسطة ${message.author.tag}`);
    return message.reply(`✅ تم فك التايم عن <@${target.id}> فقط.`);
  }

  // 2) ق / قفل (قفل الروم الحالي)
  if (cmd === 'ق' || cmd === 'قفل') {
    const canManageChannels =
      message.member.permissions.has(PermissionFlagsBits.ManageChannels) ||
      message.member.permissions.has(PermissionFlagsBits.Administrator);
    if (!canManageChannels) return message.reply('❌ لا تملك صلاحية إدارة الرومات.');

    if (!message.channel || message.channel.type !== ChannelType.GuildText) {
      return message.reply('❌ هذا الأمر يعمل داخل الرومات الكتابية فقط.');
    }

    await message.channel.permissionOverwrites.edit(message.guild.roles.everyone, {
      SendMessages: false,
    });
    return message.reply('🔒 تم قفل الروم بنجاح.');
  }

  // 3) ف / فتح (فتح الروم الحالي)
  if (cmd === 'ف' || cmd === 'فتح') {
    const canManageChannels =
      message.member.permissions.has(PermissionFlagsBits.ManageChannels) ||
      message.member.permissions.has(PermissionFlagsBits.Administrator);
    if (!canManageChannels) return message.reply('❌ لا تملك صلاحية إدارة الرومات.');

    if (!message.channel || message.channel.type !== ChannelType.GuildText) {
      return message.reply('❌ هذا الأمر يعمل داخل الرومات الكتابية فقط.');
    }

    await message.channel.permissionOverwrites.edit(message.guild.roles.everyone, {
      SendMessages: null,
    });
    return message.reply('🔓 تم فتح الروم بنجاح.');
  }

  // 4) تايم
  if (cmd === 'تايم') {
    const canMod =
      message.member.permissions.has(PermissionFlagsBits.ModerateMembers) ||
      message.member.permissions.has(PermissionFlagsBits.Administrator);
    if (!canMod) return message.reply('❌ لا تملك صلاحية إعطاء التايم.');

    const target = await resolveMember(message, restText);
    if (!target) return message.reply('❌ مثال: `تايم @عضو 10د` أو `تايم @عضو 1س`');

    const withoutUser = restText
      .replace(/<@!?\d+>/g, '')
      .replace(/\b\d{17,20}\b/g, '')
      .trim();

    const twoTokens = withoutUser.split(/\s+/).slice(0, 2).join(' ');
    const oneToken = withoutUser.split(/\s+/)[0];
    const durationMs = parseDurationMs(twoTokens) || parseDurationMs(oneToken);

    if (!durationMs) {
      return message.reply('❌ حدد مدة صحيحة مثل: `10د` أو `1س` أو `10m` أو `1h` (حد أقصى 28 يوم).');
    }
    if (!target.moderatable) {
      return message.reply('❌ لا أستطيع إعطاء تايم لهذا العضو بسبب ترتيب الرتب.');
    }

    await target.timeout(durationMs, `تايم بواسطة ${message.author.tag}`);
    return message.reply(
      `⏱️ تم إعطاء <@${target.id}> تايم لمدة **${formatDurationAr(durationMs)}**.`
    );
  }

  // 5) مسح / حذف
  if (cmd === 'مسح' || cmd === 'حذف') {
    const canManageMsg =
      message.member.permissions.has(PermissionFlagsBits.ManageMessages) ||
      message.member.permissions.has(PermissionFlagsBits.Administrator);
    if (!canManageMsg) return message.reply('❌ لا تملك صلاحية حذف الرسائل.');

    if (!message.channel || !message.channel.isTextBased() || message.channel.type === ChannelType.DM) {
      return message.reply('❌ لا يمكن المسح هنا.');
    }

    const numArg = parseInt(parts[1], 10);
    const count = Number.isFinite(numArg) ? Math.min(Math.max(numArg, 1), 100) : 10;

    const deleted = await message.channel.bulkDelete(count, true).catch(() => null);
    if (!deleted) return message.reply('❌ تعذر حذف الرسائل (قد تكون أقدم من 14 يوماً).');

    const confirm = await message.channel.send(`🧹 تم حذف **${deleted.size}** رسالة.`);
    setTimeout(() => confirm.delete().catch(() => {}), 4000);
  }

  // 6) سحب
  if (cmd === 'سحب') {
    const canMove =
      message.member.permissions.has(PermissionFlagsBits.MoveMembers) ||
      message.member.permissions.has(PermissionFlagsBits.Administrator);
    if (!canMove) return message.reply('❌ لا تملك صلاحية سحب الأعضاء.');

    const staffVoice = message.member.voice?.channel;
    if (!staffVoice) {
      return message.reply('❌ يجب أن تكون متواجداً في روم صوتي أولاً.');
    }

    const target = await resolveMember(message, restText);
    if (!target) return message.reply('❌ منشن العضو أو اكتب الآيدي الخاص به لسحبه.');
    if (!target.voice?.channel) {
      return message.reply('❌ العضو غير متواجد في أي روم صوتي.');
    }

    await target.voice.setChannel(staffVoice, `سحب بواسطة ${message.author.tag}`);
    return message.reply(`🎧 تم سحب <@${target.id}> إلى **${staffVoice.name}**.`);
  }

  // 7) كيك
  if (cmd === 'كيك') {
    const canKick =
      message.member.permissions.has(PermissionFlagsBits.KickMembers) ||
      message.member.permissions.has(PermissionFlagsBits.Administrator);
    if (!canKick) return message.reply('❌ لا تملك صلاحية طرد الأعضاء.');

    const target = await resolveMember(message, restText);
    if (!target) return message.reply('❌ منشن العضو أو اكتب الآيدي الخاص به.');
    if (!target.kickable) {
      return message.reply('❌ لا أستطيع طرد هذا العضو بسبب ترتيب الرتب.');
    }

    const reason =
      restText
        .replace(/<@!?\d+>/g, '')
        .replace(/\b\d{17,20}\b/g, '')
        .trim() || `طرد بواسطة ${message.author.tag}`;

    await target.kick(reason);
    return message.reply(`👢 تم طرد <@${target.id}> من السيرفر.`);
  }
});

client.once('ready', () => {
  console.log(`Logged in as ${client.user.tag}`);
});

registerDashboard(client, state);

const token = process.env.DISCORD_TOKEN || process.env.TOKEN;
if (!token) {
  console.error('Missing DISCORD_TOKEN / TOKEN in environment variables.');
  process.exit(1);
}

client.login(token);
