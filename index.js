const { Client, GatewayIntentBits } = require('discord.js');
const { registerDashboard } = require('./dashboard');

const client = new Client({
  intents: [GatewayIntentBits.Guilds],
});

const state = { guildConfigs: {} };

client.once('ready', () => {
  console.log(`Logged in as ${client.user.tag}`);
});

registerDashboard(client, state);

const token = process.env.DISCORD_TOKEN || process.env.TOKEN;
client.login(token);
