import fs from 'fs';
import path from 'path';

// Read version from package.json
const pkgPath = path.resolve(process.cwd(), 'package.json');
const pkgData = JSON.parse(fs.readFileSync(pkgPath, 'utf8'));
const version = pkgData.version;

// Ensure public directory exists
const publicDir = path.resolve(process.cwd(), 'public');
if (!fs.existsSync(publicDir)) {
  fs.mkdirSync(publicDir, { recursive: true });
}

// Write version.json
const versionFile = path.resolve(publicDir, 'version.json');
fs.writeFileSync(versionFile, JSON.stringify({ version }), 'utf8');

console.log(`[Build] Generated public/version.json -> v${version}`);
