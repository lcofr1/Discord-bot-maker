const {
  ActionRowBuilder,
  ButtonBuilder,
  ButtonStyle,
  ChannelType,
  Client,
  EmbedBuilder,
  GatewayIntentBits,
  PermissionFlagsBits,
} = require('discord.js');
const { registerDashboard, getGuildConfig } = require('./dashboard');

const client = new Client({
  intents: [
    GatewayIntentBits.Guilds,
    GatewayIntentBits.GuildMessages,
    GatewayIntentBits.MessageContent,
    GatewayIntentBits.GuildMembers,
    GatewayIntentBits.GuildVoiceStates,
  ],
});

const state = {
  guildConfigs: {},
};

const suggestionVotes = new Map();

function getSuggestionsChannelId(cfg) {
  if (cfg && cfg.suggestionsChannelId) {
    return String(cfg.suggestionsChannelId).trim();
  }
  return (process.env.SUGGESTIONS_CHANNEL_ID || '').trim();
}

function buildSuggestionVoteRow(upCount = 0, downCount = 0) {
  return new ActionRowBuilder().addComponents(
    new ButtonBuilder()
      .setCustomId('suggest_up')
      .setLabel(`مؤيد (${upCount})`)
      .setStyle(ButtonStyle.Success),
    new ButtonBuilder()
      .setCustomId('suggest_down')
      .setLabel(`معارض (${downCount})`)
      .setStyle(ButtonStyle.Danger)
  );
}

function parseDurationToMs(input) {
  if (!input) return null;
  const match = String(input)
    .trim()
    .match(/^(\d+)\s*(s|sec|m|min|h|hr|d|day)?$/i);
  if (!match) return null;
  const amount = Number(match[1]);
  if (!Number.isFinite(amount) || amount <= 0) return null;
  const unit = (match[2] || 'm').toLowerCase();
  if (unit.startsWith('s')) return amount * 1000;
  if (unit.startsWith('m')) return amount * 60 * 1000;
  if (unit.startsWith('h')) return amount * 60 * 60 * 1000;
  if (unit.startsWith('d')) return amount * 24 * 60 * 60 * 1000;
  return amount * 60 * 1000;
}

function extractUserId(token) {
  if (!token) return null;
  const match = String(token).trim().match(/^<@!?(\d+)>$|^(\d{15,22})$/);
  return match ? match[1] || match[2] : null;
}

client.once('ready', () => {
  console.log(`Logged in as ${client.user.tag}`);
});

client.on('messageCreate', async (message) => {
  try {
    if (message.author.bot || !message.guild || !message.channel) return;
    const cfg = getGuildConfig(message.guild.id, state);

    // نظام الاقتراحات التلقائية
    if (cfg.suggestionsEnabled !== false) {
      const suggestChannelId = getSuggestionsChannelId(cfg);
      if (suggestChannelId && message.channel.id === suggestChannelId) {
        const suggestionText = message.content.trim();
        if (!suggestionText) return;

        await message.delete().catch(() => {});

        const embed = new EmbedBuilder()
          .setAuthor({
            name: message.member?.displayName || message.author.username,
            iconURL: message.author.displayAvatarURL(),
          })
          .setTitle('💡 اقتراح جديد')
          .setDescription(suggestionText.slice(0, 4000))
          .setColor(0x3b82f6)
          .addFields(
            { name: 'مؤيد', value: '0', inline: true },
            { name: 'معارض', value: '0', inline: true }
          )
          .setTimestamp();

        const sentMsg = await message.channel.send({
          embeds: [embed],
          components: [buildSuggestionVoteRow(0, 0)],
        });

        suggestionVotes.set(sentMsg.id, {
          up: new Set(),
          down: new Set(),
        });
        return;
      }
    }

    // الأوامر النصية الإدارية
    const args = message.content.trim().split(/\s+/);
    const cmd = (args[0] || '').toLowerCase();

    // ق / قفل
    if (cmd === 'ق' || cmd === 'قفل') {
      if (!message.member?.permissions.has(PermissionFlagsBits.ManageChannels)) {
        return message.reply('❌ لا تملك صلاحية إدارة الرومات.');
      }
      await message.channel.permissionOverwrites.edit(message.guild.roles.everyone, {
        SendMessages: false,
      });
      return message.reply('🔒 تم قفل الروم.');
    }

    // ف / فتح
    if (cmd === 'ف' || cmd === 'فتح') {
      if (!message.member?.permissions.has(PermissionFlagsBits.ManageChannels)) {
        return message.reply('❌ لا تملك صلاحية إدارة الرومات.');
      }
      await message.channel.permissionOverwrites.edit(message.guild.roles.everyone, {
        SendMessages: null,
      });
      return message.reply('🔓 تم فتح الروم.');
    }

    // تايم
    if (cmd === 'تايم') {
      if (!message.member?.permissions.has(PermissionFlagsBits.ModerateMembers)) {
        return message.reply('❌ لا تملك صلاحية إعطاء تايم أوت.');
      }
      const targetId = extractUserId(args[1]);
      const durationMs = parseDurationToMs(args[2] || '10m');
      if (!targetId || !durationMs) {
        return message.reply('❌ الاستخدام: `تايم @عضو 10m`');
      }
      const member = await message.guild.members.fetch(targetId).catch(() => null);
      if (!member) return message.reply('❌ لم يتم العثور على العضو.');
      await member.timeout(durationMs, args.slice(3).join(' ') || 'تايم أوت إداري');
      return message.reply(`⏱️ تم إعطاء تايم أوت لـ <@${member.id}>.`);
    }

    // فك التايم
    if (cmd === 'فك' && args[1] === 'التايم') {
      if (!message.member?.permissions.has(PermissionFlagsBits.ModerateMembers)) {
        return message.reply('❌ لا تملك صلاحية فك التايم أوت.');
      }
      const targetId = extractUserId(args[2]);
      if (!targetId) return message.reply('❌ الاستخدام: `فك التايم @عضو`');
      const member = await message.guild.members.fetch(targetId).catch(() => null);
      if (!member) return message.reply('❌ لم يتم العثور على العضو.');
      await member.timeout(null);
      return message.reply(`✅ تم فك التايم أوت عن <@${member.id}>.`);
    }

    // مسح / حذف
    if (cmd === 'مسح' || cmd === 'حذف') {
      if (!message.member?.permissions.has(PermissionFlagsBits.ManageMessages)) {
        return message.reply('❌ لا تملك صلاحية حذف الرسائل.');
      }
      const count = Math.min(Math.max(parseInt(args[1], 10) || 10, 1), 100);
      await message.channel.bulkDelete(count, true);
      const replyMsg = await message.channel.send(`🧹 تم حذف ${count} رسالة.`);
      setTimeout(() => replyMsg.delete().catch(() => {}), 3000);
      return;
    }

    // سحب
    if (cmd === 'سحب') {
      if (!message.member?.permissions.has(PermissionFlagsBits.MoveMembers)) {
        return message.reply('❌ لا تملك صلاحية سحب الأعضاء.');
      }
      const targetId = extractUserId(args[1]);
      if (!targetId) return message.reply('❌ الاستخدام: `سحب @عضو`');
      const member = await message.guild.members.fetch(targetId).catch(() => null);
      const staffVoice = message.member?.voice?.channel;
      if (!member || !member.voice?.channel) {
        return message.reply('❌ العضو غير موجود في روم صوتي.');
      }
      if (!staffVoice) {
        return message.reply('❌ ادخل روم صوتي أولاً لسحب العضو إليه.');
      }
      await member.voice.setChannel(staffVoice);
      return message.reply(`🔊 تم سحب <@${member.id}> إلى <#${staffVoice.id}>.`);
    }

    // كيك
    if (cmd === 'كيك') {
      if (!message.member?.permissions.has(PermissionFlagsBits.KickMembers)) {
        return message.reply('❌ لا تملك صلاحية طرد الأعضاء.');
      }
      const targetId = extractUserId(args[1]);
      if (!targetId) return message.reply('❌ الاستخدام: `كيك @عضو [السبب]`');
      const member = await message.guild.members.fetch(targetId).catch(() => null);
      if (!member) return message.reply('❌ لم يتم العثور على العضو.');
      await member.kick(args.slice(2).join(' ') || 'طرد إداري');
      return message.reply(`👢 تم طرد <@${member.id}> من السيرفر.`);
    }
  } catch (err) {
    console.error('Message handler error:', err);
  }
});

client.on('interactionCreate', async (interaction) => {
  if (!interaction.guild || !interaction.guildId) return;

  if (interaction.isButton()) {
    if (interaction.customId === 'suggest_up' || interaction.customId === 'suggest_down') {
      const msgId = interaction.message.id;
      let votes = suggestionVotes.get(msgId);
      if (!votes) {
        votes = { up: new Set(), down: new Set() };
        suggestionVotes.set(msgId, votes);
      }

      const uid = interaction.user.id;
      if (interaction.customId === 'suggest_up') {
        if (votes.up.has(uid)) {
          votes.up.delete(uid);
        } else {
          votes.up.add(uid);
          votes.down.delete(uid);
        }
      } else {
        if (votes.down.has(uid)) {
          votes.down.delete(uid);
        } else {
          votes.down.add(uid);
          votes.up.delete(uid);
        }
      }

      const upCount = votes.up.size;
      const downCount = votes.down.size;

      const baseEmbed = EmbedBuilder.from(
        interaction.message.embeds[0] || new EmbedBuilder().setTitle('💡 اقتراح جديد')
      ).setFields(
        { name: 'مؤيد', value: String(upCount), inline: true },
        { name: 'معارض', value: String(downCount), inline: true }
      );

      return interaction.update({
        embeds: [baseEmbed],
        components: [buildSuggestionVoteRow(upCount, downCount)],
      });
    }
  }

  if (!interaction.isChatInputCommand()) return;
  const cfg = getGuildConfig(interaction.guildId, state);
  const found = (cfg.commands || []).find((c) => c.name === interaction.commandName);
  if (found) {
    return interaction.reply({ content: found.response || 'تم تنفيذ الأمر.' });
  }
});

client.on('guildMemberAdd', async (member) => {
  try {
    const cfg = getGuildConfig(member.guild.id, state);
    if (!cfg.welcomeEnabled || !cfg.welcomeChannelId) return;
    const ch = await member.guild.channels.fetch(cfg.welcomeChannelId).catch(() => null);
    if (!ch || ch.type !== ChannelType.GuildText) return;

    const text = (cfg.welcomeMessage || 'أهلاً {user} نورت السيرفر!')
      .replace(/\{user\}/g, `<@${member.id}>`)
      .replace(/\{server\}/g, member.guild.name);

    await ch.send(text);
  } catch (_) {}
});

registerDashboard(client, state);

const token = process.env.DISCORD_TOKEN || process.env.TOKEN;
if (!token) {
  console.error('Missing DISCORD_TOKEN / TOKEN environment variable');
  process.exit(1);
}

client.login(token);
