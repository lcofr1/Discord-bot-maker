require('dotenv').config();
const express = require('express');
const {
  Client,
  GatewayIntentBits,
  Events,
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

const commands = [
  {
    name: 'ban',
    description: 'Ban member',
    default_member_permissions: String(PermissionFlagsBits.BanMembers),
    options: [
      { name: 'user', description: 'User', type: 6, required: true },
      { name: 'reason', description: 'Reason', type: 3, required: false },
    ],
  },
  {
    name: 'kick',
    description: 'Kick member',
    default_member_permissions: String(PermissionFlagsBits.KickMembers),
    options: [
      { name: 'user', description: 'User', type: 6, required: true },
      { name: 'reason', description: 'Reason', type: 3, required: false },
    ],
  },
  {
    name: 'timeout',
    description: 'Timeout member',
    default_member_permissions: String(PermissionFlagsBits.ModerateMembers),
    options: [
      { name: 'user', description: 'User', type: 6, required: true },
      { name: 'minutes', description: 'Minutes', type: 4, min_value: 1, max_value: 40320, required: true },
      { name: 'reason', description: 'Reason', type: 3, required: false },
    ],
  },
  {
    name: 'clear',
    description: 'Clear messages',
    default_member_permissions: String(PermissionFlagsBits.ManageMessages),
    options: [
      { name: 'amount', description: 'Amount 1-100', type: 4, min_value: 1, max_value: 100, required: true },
    ],
  },
  {
    name: 'ticket',
    description: 'Send ticket panel',
    default_member_permissions: String(PermissionFlagsBits.ManageChannels),
    
