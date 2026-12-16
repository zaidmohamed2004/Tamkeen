// Starts the Daleelna API: `npm start` (in-memory) or with MONGO_URL (docker compose, Render).
import { config } from './config.js';
import { openStores } from './infra/stores.js';
import { pickIdentity, pickMailer } from './infra/adapters.js';
import { createApp } from './app.js';
import { seed } from './seed.js';

const log = (level, msg) => console.log(`${new Date().toISOString()} ${level} ${msg instanceof Error ? msg.stack : msg}`);
const { store, vault } = await openStores(config);
if (config.seed) await seed({ store, vault, vaultKey: config.vaultKey, vaultKeys: config.vaultKeys, vaultActiveKeyId: config.vaultActiveKeyId, onlyIfEmpty: true, log });
const { app } = await createApp({ store, vault, identity: pickIdentity(config), mailer: pickMailer(config, log), config, log });
const server = app.listen(config.port, () => log('info', `Daleelna API on :${config.port} (store: ${store.kind}, auth: ${config.authMode}, mail: ${config.mailMode})`));
for (const sig of ['SIGTERM', 'SIGINT']) process.on(sig, () => { server.close(); store.close(); vault.close(); process.exit(0); });
