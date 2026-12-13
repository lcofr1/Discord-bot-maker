const fs = require('fs');
const path = require('path');
const crypto = require('crypto');
const express = require('express');
const {
  ActionRowBuilder,
  ButtonBuilder,
  ButtonStyle,
  ChannelType,
  EmbedBuilder,
  PermissionFlagsBits,
  REST,
  Routes,
  SlashCommandBuilder,
} = require('discord.js');

const sessions = new Map();
const guildConfigs = new Map();
const pendingSayRequests = new Map();
const suggestionVotes = new Map();

function parseCookies(req) {
  const header = req.headers.cookie || '';
  const out = {};
  for (const part of header.split(';')) {
    const idx = part.indexOf('=');
    if (idx > -1) {
      out[part.slice(0, idx).trim()] = decodeURIComponent(part.slice(idx + 1).trim());
    }
  }
  return out;
}

function getSession(req, secret) {
  const cookies = parseCookies(req);
  const token = cookies.dash_sid;
  if (!token) return null;
  const parts = token.split('.');
  if (parts.length !== 2) return null;
  const [sid, sig] = parts;
  const expected = crypto.createHmac('sha256', secret).update(sid).digest('hex');
  if (sig.length !== expected.length) return null;
  if (!crypto.timingSafeEqual(Buffer.from(sig), Buffer.from(expected))) return null;
  const sess = sessions.get(sid);
  if (!sess || Date.now() > sess.expiresAt) {
    sessions.delete(sid);
    return null;
  }
  return sess;
}

function setSessionCookie(res, sid, secret) {
  const sig = crypto.createHmac('sha256', secret).update(sid).digest('hex');
  const val = sid + '.' + sig;
  res.setHeader(
    'Set-Cookie',
    `dash_sid=${encodeURIComponent(val)}; Path=/; HttpOnly; SameSite=Lax; Max-Age=604800`
  );
}

function resolveIndexHtml() {
  const candidates = [
    path.join(__dirname, 'index.html'),
    path.join(__dirname, 'public', 'index.html'),
  ];
  for (const p of candidates) {
    if (fs.existsSync(p)) return p;
  }
  return null;
}

function getGuildConfig(guildId, state) {
  if (state && state.guildConfigs && state.guildConfigs[guildId]) {
    return state.guildConfigs[guildId];
  }
  if (!guildConfigs.has(guildId)) {
    guildConfigs.set(guildId, {
      commands: [],
      welcomeEnabled: false,
      welcomeChannelId: '',
      welcomeMessage: 'أهلاً {user} نورت السيرفر!',
      suggestionsEnabled: true,
      suggestionsChannelId: '',
    });
  }
  return guildConfigs.get(guildId);
}

function saveGuildConfig(guildId, cfg, state) {
  const clean = {
    commands: Array.isArray(cfg.commands) ? cfg.commands : [],
    welcomeEnabled: Boolean(cfg.welcomeEnabled),
    welcomeChannelId: String(cfg.welcomeChannelId || '').trim(),
    welcomeMessage:
      typeof cfg.welcomeMessage === 'string' && cfg.welcomeMessage.trim()
        ? cfg.welcomeMessage
        : 'أهلاً {user} نورت السيرفر!',
    suggestionsEnabled:
      cfg.suggestionsEnabled === undefined ? true : Boolean(cfg.suggestionsEnabled),
    suggestionsChannelId: String(cfg.suggestionsChannelId || '').trim(),
  };
  guildConfigs.set(guildId, clean);
  if (state && typeof state === 'object') {
    state.guildConfigs =
      state.guildConfigs && typeof state.guildConfigs === 'object' ? state.guildConfigs : {};
    state.guildConfigs[guildId] = clean;
  }
  return clean;
}

async function deployGuildSlashCommands(client, guildId, commands) {
  const token = process.env.DISCORD_TOKEN || process.env.TOKEN || client.token;
  const appId = process.env.CLIENT_ID || client.application?.id || client.user?.id;
  if (!token || !appId) {
    throw new Error('تعذر نشر الأوامر: تأكد من توفر التوكن و CLIENT_ID.');
  }

  const built = [
    new SlashCommandBuilder()
      .setName('say')
      .setDescription('إرسال رسالة تحتاج موافقة الإدارة العليا')
      .addStringOption((opt) =>
        opt.setName('message').setDescription('النص المطلوب إرساله').setRequired(true)
      )
      .addChannelOption((opt) =>
        opt
          .setName('channel')
          .setDescription('الروم المستهدف (اختياري)')
          .addChannelTypes(ChannelType.GuildText)
          .setRequired(false)
      )
      .toJSON(),
  ];

  const reserved = new Set(['say']);

  for (const cmd of commands || []) {
    if (!cmd || !cmd.name) continue;
    const cleanName = String(cmd.name)
      .toLowerCase()
      .replace(/[^a-z0-9_-]/g, '')
      .slice(0, 32);
    if (!cleanName || reserved.has(cleanName)) continue;

    built.push(
      new SlashCommandBuilder()
        .setName(cleanName)
        .setDescription(String(cmd.description || 'أمر مخصص').slice(0, 100))
        .toJSON()
    );
  }

  const rest = new REST({ version: '10' }).setToken(token);
  await rest.put(Routes.applicationGuildCommands(appId, guildId), { body: built });
}

async function findUpperAdminChannel(guild) {
  const envChannelId = (process.env.ADMIN_REVIEW_CHANNEL_ID || '').trim();
  if (envChannelId) {
    const ch = await guild.channels.fetch(envChannelId).catch(() => null);
    if (ch && ch.type === ChannelType.GuildText) return ch;
  }

  const channels = await guild.channels.fetch().catch(() => null);
  if (!channels) return null;

  const textChannels = channels.filter((c) => c && c.type === ChannelType.GuildText);
  const namedUpper = textChannels.find((c) =>
    /(إدارة|ادارة|عليا|upper|admin|review|اعتماد)/i.test(c.name || '')
  );
  if (namedUpper) return namedUpper;

  return textChannels.first() || null;
}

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

function registerDashboard(client, state = {}) {
  const app = express();
  const PORT = process.env.PORT || 3000;
  const SESSION_SECRET = process.env.SESSION_SECRET || 'default_dev_session_secret';

  app.use(express.json());

  app.get('/', (req, res) => {
    const htmlPath = resolveIndexHtml();
    if (!htmlPath) {
      return res.status(404).type('text/plain').send('لم يتم العثور على ملف index.html');
    }
    res.sendFile(htmlPath);
  });

  app.get('/auth/discord', (req, res) => {
    const clientId = process.env.CLIENT_ID || client.application?.id || client.user?.id;
    const redirectUri = (process.env.REDIRECT_URI || '').trim();
    if (!clientId || !redirectUri) {
      return res
        .status(500)
        .type('text/plain')
        .send('يرجى ضبط CLIENT_ID و REDIRECT_URI في متغيرات البيئة.');
    }

    const oauthState = crypto.randomBytes(16).toString('hex');
    sessions.set('oauth_' + oauthState, {
      expiresAt: Date.now() + 10 * 60 * 1000,
    });

    const params = new URLSearchParams({
      client_id: clientId,
      redirect_uri: redirectUri,
      response_type: 'code',
      scope: 'identify guilds',
      state: oauthState,
    });

    res.redirect('https://discord.com/api/oauth2/authorize?' + params.toString());
  });

  app.get('/auth/discord/callback', async (req, res) => {
    try {
      const { code, state: oauthState } = req.query;
      if (!code || !oauthState) {
        return res.status(400).send('طلب تسجيل الدخول غير مكتمل.');
      }
      const pending = sessions.get('oauth_' + oauthState);
      sessions.delete('oauth_' + oauthState);
      if (!pending || Date.now() > pending.expiresAt) {
        return res.status(400).send('انتهت صلاحية جلسة التحقق، أعد المحاولة.');
      }

      const clientId = process.env.CLIENT_ID || client.application?.id || client.user?.id;
      const clientSecret = process.env.CLIENT_SECRET;
      const redirectUri = (process.env.REDIRECT_URI || '').trim();
      if (!clientId || !clientSecret || !redirectUri) {
        return res.status(500).send('إعدادات OAuth2 غير مكتملة في متغيرات البيئة.');
      }

      const tokenRes = await fetch('https://discord.com/api/oauth2/token', {
        method: 'POST',
        headers: { 'Content-Type': 'application/x-www-form-urlencoded' },
        body: new URLSearchParams({
          client_id: clientId,
          client_secret: clientSecret,
          grant_type: 'authorization_code',
          code: String(code),
          redirect_uri: redirectUri,
        }),
      });

      if (!tokenRes.ok) {
        return res.status(401).send('فشل التحقق من رمز الدخول مع Discord.');
      }
      const tokenData = await tokenRes.json();

      const userRes = await fetch('https://discord.com/api/users/@me', {
        headers: { Authorization: 'Bearer ' + tokenData.access_token },
      });
      if (!userRes.ok) {
        return res.status(401).send('تعذر جلب بيانات حساب المستخدم.');
      }
      const userData = await userRes.json();

      let guildsData = [];
      const guildsRes = await fetch('https://discord.com/api/users/@me/guilds', {
        headers: { Authorization: 'Bearer ' + tokenData.access_token },
      });
      if (guildsRes.ok) {
        guildsData = await guildsRes.json();
      }

      const sid = crypto.randomBytes(24).toString('hex');
      sessions.set(sid, {
        user: {
          id: userData.id,
          username: userData.username,
          globalName: userData.global_name || userData.username,
        },
        guilds: guildsData.map((g) => ({
          id: g.id,
          name: g.name,
          owner: Boolean(g.owner),
          permissions: String(g.permissions || '0'),
        })),
        expiresAt: Date.now() + 7 * 24 * 60 * 60 * 1000,
      });

      setSessionCookie(res, sid, SESSION_SECRET);
      res.redirect('/');
    } catch (err) {
      res.status(500).send('حدث خطأ أثناء تسجيل الدخول: ' + (err.message || ''));
    }
  });

  app.post('/auth/logout', (req, res) => {
    const cookies = parseCookies(req);
    const token = cookies.dash_sid;
    if (token) {
      const sid = token.split('.')[0];
      sessions.delete(sid);
    }
    res.setHeader('Set-Cookie', 'dash_sid=; Path=/; HttpOnly; Max-Age=0');
    res.json({ ok: true });
  });

  app.get('/api/me', (req, res) => {
    const sess = getSession(req, SESSION_SECRET);
    res.json({
      botReady: Boolean(client.isReady ? client.isReady() : client.user),
      user: sess ? sess.user : null,
    });
  });

  app.get('/api/guilds', (req, res) => {
    const sess = getSession(req, SESSION_SECRET);
    if (!sess) {
      return res.status(401).json({ error: 'يجب تسجيل الدخول أولاً.' });
    }
    const MANAGE_GUILD = 0x20n;
    const ADMINISTRATOR = 0x8n;

    const shared = (sess.guilds || [])
      .filter((g) => {
        const perms = BigInt(g.permissions || '0');
        const canManage =
          g.owner ||
          (perms & ADMINISTRATOR) === ADMINISTRATOR ||
          (perms & MANAGE_GUILD) === MANAGE_GUILD;
        return canManage && client.guilds.cache.has(g.id);
      })
      .map((g) => ({
        id: g.id,
        name: g.name,
      }));

    res.json({ guilds: shared });
  });

  app.get('/api/config/:guildId', (req, res) => {
    const sess = getSession(req, SESSION_SECRET);
    if (!sess) {
      return res.status(401).json({ error: 'يجب تسجيل الدخول أولاً.' });
    }
    const { guildId } = req.params;
    if (!client.guilds.cache.has(guildId)) {
      return res.status(404).json({ error: 'البوت غير موجود في هذا السيرفر.' });
    }
    res.json(getGuildConfig(guildId, state));
  });

  app.put('/api/config/:guildId', async (req, res) => {
    const sess = getSession(req, SESSION_SECRET);
    if (!sess) {
      return res.status(401).json({ error: 'يجب تسجيل الدخول أولاً.' });
    }
    const { guildId } = req.params;
    if (!client.guilds.cache.has(guildId)) {
      return res.status(404).json({ error: 'البوت غير موجود في هذا السيرفر.' });
    }

    try {
      const saved = saveGuildConfig(guildId, req.body || {}, state);
      await deployGuildSlashCommands(client, guildId, saved.commands);
      res.json({ ok: true, config: saved });
    } catch (err) {
      res.status(500).json({ error: err.message || 'تعذر حفظ ونشر الإعدادات.' });
    }
  });

  client.on('messageCreate', async (message) => {
    try {
      if (message.author.bot || !message.guild || !message.channel) return;
      const cfg = getGuildConfig(message.guild.id, state);
      if (cfg.suggestionsEnabled === false) return;

      const suggestChannelId = getSuggestionsChannelId(cfg);
      if (!suggestChannelId || message.channel.id !== suggestChannelId) return;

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
    } catch (_) {}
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

      if (
        interaction.customId.startsWith('say_approve:') ||
        interaction.customId.startsWith('say_reject:')
      ) {
        const isUpperAdmin =
          interaction.memberPermissions?.has(PermissionFlagsBits.Administrator) ||
          interaction.guild.ownerId === interaction.user.id;

        if (!isUpperAdmin) {
          return interaction.reply({
            content: '❌ هذا القرار خاص بالإدارة العليا فقط.',
            ephemeral: true,
          });
        }

        const [action, reqId] = interaction.customId.split(':');
        const reqData = pendingSayRequests.get(reqId);
        if (!reqData) {
          return interaction.reply({
            content: '⚠️ تم التعامل مع هذا الطلب مسبقاً أو انتهت صلاحيته.',
            ephemeral: true,
          });
        }

        pendingSayRequests.delete(reqId);

        if (action === 'say_approve') {
          const targetCh = await interaction.guild.channels
            .fetch(reqData.targetChannelId)
            .catch(() => null);
          if (targetCh && targetCh.type === ChannelType.GuildText) {
            await targetCh.send(reqData.message);
          }

          const approvedEmbed = EmbedBuilder.from(
            interaction.message.embeds[0] || new EmbedBuilder()
          )
            .setColor(0x22c55e)
            .setFooter({ text: `تمت الموافقة بواسطة ${interaction.user.tag}` });

          return interaction.update({ embeds: [approvedEmbed], components: [] });
        } else {
          const rejectedEmbed = EmbedBuilder.from(
            interaction.message.embeds[0] || new EmbedBuilder()
          )
            .setColor(0xef4444)
            .setFooter({ text: `تم الرفض بواسطة ${interaction.user.tag}` });

          return interaction.update({ embeds: [rejectedEmbed], components: [] });
        }
      }
    }

    if (!interaction.isChatInputCommand()) return;
    const cfg = getGuildConfig(interaction.guildId, state);

    if (interaction.commandName === 'say') {
      const text = interaction.options.getString('message', true).trim();
      const targetChannel = interaction.options.getChannel('channel') || interaction.channel;

      if (!text) {
        return interaction.reply({ content: '❌ اكتب نصاً لإرساله.', ephemeral: true });
      }

      const reviewChannel = await findUpperAdminChannel(interaction.guild);
      if (!reviewChannel) {
        return interaction.reply({
          content: '❌ لم يتم العثور على روم للإدارة العليا لاعتماد الرسالة.',
          ephemeral: true,
        });
      }

      const reqId = crypto.randomBytes(6).toString('hex');
      pendingSayRequests.set(reqId, {
        message: text,
        targetChannelId: targetChannel.id,
      });

      const embed = new EmbedBuilder()
        .setTitle('📩 طلب إرسال رسالة (/say) بانتظار موافقة الإدارة العليا')
        .setColor(0xf59e0b)
        .addFields(
          { name: 'مقدم الطلب', value: `<@${interaction.user.id}>`, inline: true },
          { name: 'الروم المستهدف', value: `<#${targetChannel.id}>`, inline: true },
          { name: 'محتوى الرسالة', value: text.slice(0, 1024) }
        );

      const row = new ActionRowBuilder().addComponents(
        new ButtonBuilder()
          .setCustomId(`say_approve:${reqId}`)
          .setLabel('موافقة الإدارة العليا')
          .setStyle(ButtonStyle.Success),
        new ButtonBuilder()
          .setCustomId(`say_reject:${reqId}`)
          .setLabel('رفض')
          .setStyle(ButtonStyle.Danger)
      );

      await reviewChannel.send({ embeds: [embed], components: [row] });

      return interaction.reply({
        content: `⏳ تم إرسال طلب الرسالة إلى الإدارة العليا (<#${reviewChannel.id}>) ولن تُنشر إلا بعد الموافقة.`,
        ephemeral: true,
      });
    }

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

  app.listen(PORT, '0.0.0.0', () => console.log('Dashboard listening on ' + PORT));
}

module.exports = { registerDashboard };
    
