/**
 * Validates the email settings and exits. infra/deploy.sh runs this from the
 * new image before replacing the running API, so a missing setting stops the
 * deploy instead of taking the site down.
 */
import { loadEmailConfig } from "./config.js";

try {
  console.log(`[email] settings OK (EMAIL_PROVIDER=${loadEmailConfig().provider})`);
} catch (err) {
  console.error(`[email] ${(err as Error).message}`);
  process.exit(1);
}
