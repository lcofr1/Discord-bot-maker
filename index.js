require('dotenv').config();

const { Client, Collection, GatewayIntentBits, Partials } = require('discord.js');
const { loadCommands, deployCommands } = require('./handlers/commandHandler');
const { loadEvents } = require('./handlers/eventHandler');
const config = require('./config/config');

const client = new Client({
  intents: [
    GatewayIntentBits.Guilds,
    GatewayIntentBits.GuildMessages,
    GatewayIntentBits.MessageContent,
    GatewayIntentBits.GuildMembers,
    GatewayIntentBits.GuildModeration
  ],
  partials: [
    Partials.Channel,
    Partials.Message,
    Partials.GuildMember
  ]
});

client.commands = new Collection();
client.slashCommands = [];

loadCommands(client);
loadEvents(client);

client.once('ready', async () => {
  try {
    await deployCommands(client);
  } catch (err) {
    console.error('فشل مزامنة أوامر السلاش:', err);
  }
});

process.on('unhandledRejection', (error) => {
  console.error('Unhandled Rejection:', error);
});

process.on('uncaughtException', (error) => {
  console.error('Uncaught Exception:', error);
});

const token = process.env.DISCORD_TOKEN;
if (!token) {
  console.error('خطأ: متغير البيئة DISCORD_TOKEN غير مضبوط.');
  process.exit(1);
}

client.login(token).catch((err) => {
  console.error('فشل تسجيل دخول البوت:', err);
  process.exit(1);
});
