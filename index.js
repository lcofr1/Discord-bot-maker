require('dotenv').config();
const express = require('express');
const {
  Client,
  GatewayIntentBits,
  Events,
  SlashCommandBuilder,
  REST,
  Routes,
  EmbedBuilder,
  ActionRowBuilder,
  ButtonBuilder,
  ButtonStyle,
  ChannelType,
  PermissionFlagsBits,
} = require('discord.js');

const app = express();
const PORT = process.env.PORT || 3000;
const TOKEN = process.env.DISCORD_TOKEN;

if (!TOKEN) {
  console.error('DISCORD_TOKEN missing');
  process.exit(1);
}

app.use(express.json());

const client = new Client({
  intents: [GatewayIntentBits.Guilds, GatewayIntentBits.GuildMessages],
});

const cfg = {
  channelId: '',
  roleId: '',
  title: 'Tickets',
  desc: 'Click the button to open a ticket.',
  welcome: 'Welcome {user}, write your issue here.',
};

const esc = (s) =>
  String(s || '')
    .replace(/&/g, '&amp;')
    .replace(/</g, '&lt;')
    .replace(/>/g, '&gt;')
    .replace(/"/g, '&quot;');

function getChannels() {
  const out = [];
  for (const g of client.guilds.cache.values()) {
    for (const c of g.channels.cache.values()) {
      if (c.type === ChannelType.GuildText) out.push({ id: c.id, name: c.name });
    }
  }
  return out;
}

function getRoles() {
  const out = [];
  for (const g of client.guilds.cache.values()) {
    for (const r of g.roles.cache.values()) {
      if (!r.managed && r.id !== g.id) out.push({ id: r.id, name: r.name });
    }
  }
  return out;
}

const commands = [
  new SlashCommandBuilder()
    .setName('ban')
    .setDescription('Ban member')
    .addUserOption((o) => o.setName('user').setDescription('User').setRequired(true))
    .addStringOption((o) => o.setName('reason').setDescription('Reason'))
    .setDefaultMemberPermissions(PermissionFlagsBits.BanMembers)
    .toJSON(),
  new SlashCommandBuilder()
    .setName('kick')
    .setDescription('Kick member')
    .addUser
  
