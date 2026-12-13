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
const suggestionVotes = new Map(); // messageId -> { up: Set<userId>, down: Set<userId> }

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
      
