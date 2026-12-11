import { check } from '@webawesome/scripts/check-anatomy.js';

await check().catch(error => {
  console.error(error);
  process.exit(1);
});
