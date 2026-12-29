const fs = require('fs');
const path = require('path');
const { REST, Routes } = require('discord.js');

function getCommandFiles(dirPath) {
  const entries = fs.readdirSync(dirPath, { withFileTypes: true });
  const files = [];

  for (const entry of entries) {
    const fullPath = path.join(dirPath, entry.name);
    if (entry.isDirectory()) {
      files.push(...getCommandFiles(fullPath));
    } else if (entry.isFile() && entry.name.endsWith('.js')) {
      files.push(fullPath);
    }
  }

  return files;
}

function loadCommands(client) {
  const commandsDir = path.resolve(process.cwd(), 'commands');
  client.commands.clear();
  client.slashCommands = [];

  if (!fs.existsSync(commandsDir)) {
    fs.mkdirSync(commandsDir, { recursive: true });
    console.warn('تم إنشاء مجلد commands/ لعدم وجوده.');
    return;
  }

  const commandFiles = getCommandFiles(commandsDir);
  let loadedCount = 0;

  for (const filePath of commandFiles) {
    delete require.cache[require.resolve(filePath)];
    const command = require(filePath);

    if (!command || !command.data || !command.execute) {
      console.warn(`تخطي ملف أمر غير مكتمل: ${filePath}`);
      continue;
    }

    const commandName = command.data.name;
    client.commands.set(commandName, command);
    client.slashCommands.push(command.data.toJSON());
    loadedCount++;
  }

  console.log(`تم تحميل ${loadedCount} أمر بنجاح.`);
}

async function deployCommands(client) {
  const token = process.env.DISCORD_TOKEN;
  const clientId = process.env.CLIENT_ID;
  const guildId = process.env.GUILD_ID;

  if (!token || !clientId) {
    console.warn('تخطي مزامنة السلاش: ناقص DISCORD_TOKEN أو CLIENT_ID.');
    return;
  }

  const rest = new REST({ version: '10' }).setToken(token);
  const route = guildId
    ? Routes.applicationGuildCommands(clientId, guildId)
    : Routes.applicationCommands(clientId);

  await rest.put(route, { body: client.slashCommands });
  console.log(`تمت مزامنة ${client.slashCommands.length} أمر سلاش مع Discord.`);
}

module.exports = {
  loadCommands,
  deployCommands
};
