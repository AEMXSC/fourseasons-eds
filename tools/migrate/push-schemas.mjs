// Save the five models to the site, where Experience Workspace and SC Studio read them.
// Usage: node tools/migrate/push-schemas.mjs
import fs from 'node:fs';
import { writeSource, readSource } from './lib/aem.mjs';

for (const name of ['property', 'experience', 'restaurant', 'offer', 'campaign']) {
  const body = fs.readFileSync(`tools/migrate/schemas/${name}.json`, 'utf8');
  const path = `/.da/forms/schemas/${name}.json`;
  const status = await writeSource(path, body, 'application/json');
  const back = JSON.parse(await readSource(path));
  console.log(status, path, back['x-metadata'] === 'recordMetadata' ? 'read back ok' : 'READ BACK DIFFERS');
}
