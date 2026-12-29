const fs = require('fs');
const path = require('path');

function ensureFile(filePath, defaultData = {}) {
  const fullPath = path.resolve(process.cwd(), filePath);
  const dir = path.dirname(fullPath);

  if (!fs.existsSync(dir)) {
    fs.mkdirSync(dir, { recursive: true });
  }

  if (!fs.existsSync(fullPath)) {
    fs.writeFileSync(fullPath, JSON.stringify(defaultData, null, 2), 'utf8');
  }

  return fullPath;
}

function readJson(filePath, defaultData = {}) {
  const fullPath = ensureFile(filePath, defaultData);

  try {
    const raw = fs.readFileSync(fullPath, 'utf8');
    return raw.trim() ? JSON.parse(raw) : defaultData;
  } catch (err) {
    console.error(`خطأ في قراءة ملف JSON (${filePath}):`, err.message);
    return defaultData;
  }
}

function writeJson(filePath, data) {
  const fullPath = ensureFile(filePath, data);
  const tempPath = `${fullPath}.tmp`;

  fs.writeFileSync(tempPath, JSON.stringify(data, null, 2), 'utf8');
  fs.renameSync(tempPath, fullPath);
}

module.exports = {
  readJson,
  writeJson
};

