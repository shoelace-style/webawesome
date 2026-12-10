import { check } from '@webawesome/scripts/check-css-parts.js';

await check().catch(error => {
  console.error(error);
  process.exit(1);
});
