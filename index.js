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
  console.error('❌ DISCORD_TOKEN missing');
  process.exit(1);
}

app.use(express.json());

const client = new Client({
  intents: [GatewayIntentBits.Guilds, GatewayIntentBits.GuildMessages],
});

const cfg = {
  channelId: '',
  roleId: '',
  title: '🎫 نظام التذاكر',
  desc: 'اضغط على الزر لفتح تذكرة جديدة.',
  welcome: 'أهلاً بك {user}، اكتب مشكلتك هنا.',
};

const esc = (s) =>
  String(s || '')
    .replace(/&/g, '&amp;')
    .replace(/</g, '&lt;')
    .replace(/>/g, '&gt;')
    .replace(/"/g, '&quot;');

function getChannels() {
  const list = [];
  for (const g of client.guilds.cache.values()) {
    for (const c of g.channels.cache.values()) {
      if (c.type === ChannelType.GuildText) {
        list.push({ id: c.id, name: c.name });
      }
    }
  }
  return list;
}

function getRoles() {
  const list = [];
  for (const g of client.guilds.cache.values()) {
    for (const r of g.roles.cache.values()) {
      if (!r.managed && r.id !== g.id) {
        list.push({ id: r.id, name: r.name });
      }
    }
  }
  return list;
}

const commands = [
  new SlashCommandBuilder()
    .setName('ban')
    .setDescription('حظر عضو')
    .addUserOption((o) =>
      o.setName('user').setDescription('العضو').setRequired(true)
    )
    .addStringOption((o) =>
      o.setName('reason').setDescription('السبب')
    )
    .setDefaultMemberPermissions(PermissionFlagsBits.BanMembers)
    .toJSON(),

  new SlashCommandBuilder()
    .setName('kick')
    .setDescription('طرد عضو')
    .addUserOption((o) =>
      o.setName('user').setDescription('العضو').setRequired(true)
    )
    .addStringOption((o) =>
      o.setName('reason').setDescription('السبب')
    )
    .setDefaultMemberPermissions(PermissionFlagsBits.KickMembers)
    .toJSON(),

  new SlashCommandBuilder()
    .setName('timeout')
    .setDescription('تايم أوت لعضو')
    .addUserOption((o) =>
      o.setName('user').setDescription('العضو').setRequired(true)
    )
    .addIntegerOption((o) =>
      o
        .setName('minutes')
        .setDescription('المدة بالدقائق')
        .setMinValue(1)
        .setMaxValue(40320)
        .setRequired(true)
    )
    .addStringOption((o) =>
      o.setName('reason').setDescription('السبب')
    )
    .setDefaultMemberPermissions(PermissionFlagsBits.ModerateMembers)
    .toJSON(),

  new SlashCommandBuilder()
    .setName('clear')
    .setDescription('حذف رسائل')
    .addIntegerOption((o) =>
      o
        .setName('amount')
        .setDescription('العدد 1-100')
        .setMinValue(1)
        .setMaxValue(100)
        .setRequired(true)
    )
    .setDefaultMemberPermissions(PermissionFlagsBits.ManageMessages)
    .toJSON(),

  new SlashCommandBuilder()
    .setName('ticket')
    .setDescription('إرسال بانل التذاكر')
    .addChannelOption((o) =>
      o
        .setName('channel')
        .setDescription('الروم')
                      
