const fs = require('fs');
const path = require('path');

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

module.exports = {
  loadCommands
};
