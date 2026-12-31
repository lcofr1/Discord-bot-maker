require('dotenv').config();
const fs = require('fs');
const path = require('path');
const {
  Client,
  Collection,
  GatewayIntentBits,
  Partials,
  REST,
  Routes
} = require('discord.js');

const client = new Client({
  intents: [
    GatewayIntentBits.Guilds,
    GatewayIntentBits.GuildMessages,
    GatewayIntentBits.MessageContent,
    GatewayIntentBits.DirectMessages
  ],
  partials: [Partials.Channel, Partials.Message]
});

client.commands = new Collection();

// تحميل أوامر السلاش من مجلد commands
const commandsPath = path.join(__dirname, 'commands');
const slashCommandsPayload = [];

if (fs.existsSync(commandsPath)) {
  const commandFiles = fs
    .readdirSync(commandsPath)
    .filter((file) => file.endsWith('.js'));

  for (const file of commandFiles) {
    const filePath = path.join(commandsPath, file);
    try {
      const command = require(filePath);
      if (command?.data && typeof command?.execute === 'function') {
        client.commands.set(command.data.name, command);
        slashCommandsPayload.push(command.data.toJSON());
        console.log(`Loaded command: /${command.data.name} (${file})`);
      } else {
        console.warn(`Skipped command file (missing data/execute): ${file}`);
      }
    } catch (err) {
      console.error(`Failed to load command ${file}:`, err);
    }
  }
}

// تحميل الأحداث من مجلد events
const eventsPath = path.join(__dirname, 'events');
if (fs.existsSync(eventsPath)) {
  const eventFiles = fs
    .readdirSync(eventsPath)
    .filter((file) => file.endsWith('.js'));

  for (const file of eventFiles) {
    const filePath = path.join(eventsPath, file);
    try {
      const event = require(filePath);
      if (event?.name && typeof event?.execute === 'function') {
        if (event.once) {
          client.once(event.name, (...args) => event.execute(...args, client));
        } else {
          client.on(event.name, (...args) => event.execute(...args, client));
        }
        console.log(`Loaded event: ${event.name} (${file})`);
      }
    } catch (err) {
      console.error(`Failed to load event ${file}:`, err);
    }
  }
}

// تسجيل أوامر السلاش عند الجاهزية + تصفير الأوامر العامة المكررة
let commandsSynced = false;

client.once('ready', async () => {
  console.log(`Logged in as ${client.user.tag}`);
  if (commandsSynced) return;
  commandsSynced = true;

  const token = process.env.DISCORD_TOKEN;
  const clientId = process.env.CLIENT_ID || client.user.id;

  if (!token || !clientId) {
    console.warn('Missing DISCORD_TOKEN or CLIENT_ID; skipping slash command sync.');
    return;
  }

  const rest = new REST({ version: '10' }).setToken(token);
  try {
    if (process.env.GUILD_ID) {
      await rest.put(Routes.applicationCommands(clientId), { body: [] });
      await rest.put(
        Routes.applicationGuildCommands(clientId, process.env.GUILD_ID),
        { body: slashCommandsPayload }
      );
      console.log(`Registered ${slashCommandsPayload.length} guild slash commands.`);
    } else {
      await rest.put(Routes.applicationCommands(clientId), {
        body: slashCommandsPayload
      });
      console.log(`Registered ${slashCommandsPayload.length} global slash commands.`);
    }
  } catch (err) {
    console.error('Failed to register slash commands:', err);
  }
});

// حماية من الأخطاء غير المتوقعة في Railway
process.on('unhandledRejection', (err) => {
  console.error('Unhandled Rejection:', err);
});

process.on('uncaughtException', (err) => {
  console.error('Uncaught Exception:', err);
});

client.login(process.env.DISCORD_TOKEN);
