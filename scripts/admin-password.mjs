// Makes the ADMIN_PASSWORD_HASH line for deploy/.env. The password is read from standard input, so it
// doesn't end up in the shell's history:   node scripts/admin-password.mjs
import { randomBytes, scryptSync } from "node:crypto";
let text = "";
if (process.stdin.isTTY) process.stderr.write("New password, then Enter: ");
for await (const part of process.stdin) { text += part; if (text.includes("\n")) break; }
const password = text.split("\n")[0].trim().normalize("NFKC");
if (password.length < 8) { console.error("Use at least 8 characters."); process.exit(1); }
const N = 65536, r = 8, p = 1, salt = randomBytes(16);
console.log(`ADMIN_PASSWORD_HASH=scrypt:${N}:${r}:${p}:${salt.toString("base64url")}:${scryptSync(password, salt, 32, { N, r, p, maxmem: 256 * N * r }).toString("base64url")}`);
process.exit(0);
