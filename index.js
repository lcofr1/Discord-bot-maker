require('dotenv').config();
const express = require('express');
const {
  Client,
  GatewayIntentBits,
  Events,
  SlashCommandBuilder,
  REST,
  Routes,
  AttachmentBuilder,
  PermissionFlagsBits,
} = require('discord.js');

const app = express();
const PORT = process.env.PORT || 3000;
const TOKEN = process.env.DISCORD_TOKEN;

if (!TOKEN) {
  console.error('❌ DISCORD_TOKEN غير موجود في متغيرات البيئة.');
  process.exit(1);
}

const client = new Client({
  intents: [
    GatewayIntentBits.Guilds,
    GatewayIntentBits.GuildMembers,
    GatewayIntentBits.GuildMessages,
  ],
});

const BOT_TYPES = {
  ticket: 'Ticket System (تذاكر)',
  mod_welcome: 'Moderation + Welcome (إدارة + ترحيب)',
  moderation: 'Moderation Only (إدارة فقط)',
  welcome: 'Welcome Only (ترحيب فقط)',
};

function sanitizeSlug(name) {
  const cleaned = String(name || 'custom-bot')
    .toLowerCase()
    .replace(/[^a-z0-9-_]/g, '-')
    .replace(/-+/g, '-')
    .replace(/^-|-$/g, '');
  return cleaned || 'custom-bot';
}

function escapeSingleQuote(str) {
  return String(str || '').replace(/\\/g, '\\\\').replace(/'/g, "\\'");
}

function buildGeneratedFiles(botName, type) {
  const safeName = String(botName || 'CustomBot').trim() || 'CustomBot';
  const pkgName = sanitizeSlug(safeName);
  const escapedName = escapeSingleQuote(safeName);

  const pkgJson = {
    name: pkgName,
    version: '1.0.0',
    description: `${safeName} - Generated Discord Bot`,
    main: 'index.js',
    scripts: {
      start: 'node index.js',
    },
    dependencies: {
      'discord.js': '^14.16
        
