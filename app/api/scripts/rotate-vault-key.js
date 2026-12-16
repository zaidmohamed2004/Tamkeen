import { config } from '../src/config.js';
import { openStores } from '../src/infra/stores.js';
import { createConsentModule } from '../src/modules/consent/index.js';

let stores;
try {
  if (!process.env.MONGO_URL) throw new Error('MONGO_URL is required for vault key rotation');
  stores = await openStores(config);
  const consent = createConsentModule({
    vault: stores.vault,
    key: config.vaultKey,
    keys: config.vaultKeys,
    activeKeyId: config.vaultActiveKeyId,
  }).service;
  const result = await consent.rotateKeys();
  console.log(`Rotated records: ${result.changed}`);
} catch {
  console.error('Vault key rotation failed');
  process.exitCode = 1;
} finally {
  if (stores) {
    await stores.store.close();
    await stores.vault.close();
  }
}
