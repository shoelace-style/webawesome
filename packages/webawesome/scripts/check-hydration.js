import { check } from '@webawesome/scripts/check-hydration.js';

await check().catch(error => {
  console.error(error);
  process.exit(1);
});
