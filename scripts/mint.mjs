// Usage: SECRET=... node scripts/mint.mjs <course-id> <https://your-host>
import { createHmac } from 'node:crypto';

const [course, host = 'http://localhost:8787'] = process.argv.slice(2);
const secret = process.env.SECRET;
if (!secret || !course || !/^[a-z0-9-]{1,40}$/.test(course)) {
  console.error('Usage: SECRET=... node scripts/mint.mjs <course-id [a-z0-9-]> [https://host]');
  process.exit(1);
}
const token = (role) => {
  const sig = createHmac('sha256', secret).update(`${role}.${course}`).digest('base64url');
  return `${role}.${course}.${sig}`;
};
console.log(`Instructor: ${host}/?t=${token('instructor')}`);
console.log(`Pupils:     ${host}/?t=${token('pupil')}`);
