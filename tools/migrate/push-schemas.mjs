// Save the six models to the site, where Experience Workspace and SC Studio read them.
// Usage: node tools/migrate/push-schemas.mjs [name ...]
import fs from 'node:fs';
import { writeSource, readSource } from './lib/aem.mjs';

const names = process.argv.slice(2);
for (const name of names.length ? names : ['property', 'experience', 'restaurant', 'offer', 'room', 'campaign']) {
  const body = fs.readFileSync(`tools/migrate/schemas/${name}.json`, 'utf8');
  const path = `/.da/forms/schemas/${name}.json`;
  const status = await writeSource(path, body, 'application/json');
  const back = JSON.parse(await readSource(path));
  console.log(status, path, back['x-metadata'] === 'recordMetadata' ? 'read back ok' : 'READ BACK DIFFERS');
}
