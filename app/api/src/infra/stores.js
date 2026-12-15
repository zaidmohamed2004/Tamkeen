// Opens the Main Database and the Sensitive Store. In production they are separate databases
// with separate database users (VAULT_URL carries the vault user's credentials).
import { createMemoryStore } from '../adapters/store/memoryStore.js';
import { createMongoStore } from '../adapters/store/mongoStore.js';

export async function openStores(config) {
  if (!config.mongoUrl) return { store: createMemoryStore('daleelna'), vault: createMemoryStore('daleelna_vault') };
  const store = await createMongoStore(config.mongoUrl, config.mainDb);
  const vault = await createMongoStore(config.vaultUrl, config.vaultDb);
  return { store, vault };
}
