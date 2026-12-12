require('dotenv').config();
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
const { registerRateAndSend } = require('./rateAndSend');
const { registerDashboard } = require('./dashboard');

const TOKEN = process.env.DISCORD_TOKEN;

if (!TOKEN) {
  console.error('DISCORD_TOKEN missing');
  process.exit(1);
}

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
    options: [
      { name: 'channel', description: 'Text channel', type: 7, channel_types: [ChannelType.GuildText], required: false },
    ],
  },
  {
    name: 'rate',
    description: 'Submit a rating from 1 to 5',
    options: [
      { name: 'stars', description: 'Rating 1-5', type: 4, min_value: 1, max_value: 
       
