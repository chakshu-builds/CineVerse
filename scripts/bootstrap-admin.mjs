import bcrypt from "bcryptjs";
import { PrismaClient, UserRole } from "@prisma/client";

const prisma = new PrismaClient();

function parseArg(flag) {
  const idx = process.argv.indexOf(flag);
  if (idx !== -1 && process.argv[idx + 1]) return process.argv[idx + 1];
  return null;
}

const email = (
  parseArg("--email") ||
  process.env.CINEVERSE_ADMIN_EMAIL ||
  ""
)
  .trim()
  .toLowerCase();
const password =
  parseArg("--password") || process.env.CINEVERSE_ADMIN_PASSWORD || "";
const name = (
  parseArg("--name") ||
  process.env.CINEVERSE_ADMIN_NAME ||
  "CineVerse Administrator"
).trim();
const roleInput = (parseArg("--role") || "SUPER_ADMIN").toUpperCase();

if (!email || !email.includes("@")) {
  console.error(
    "Usage: node scripts/bootstrap-admin.mjs --email <email> --password <password> [--name <name>] [--role SUPER_ADMIN|MANAGER|STAFF]\n" +
      "Or set CINEVERSE_ADMIN_EMAIL and CINEVERSE_ADMIN_PASSWORD in environment."
  );
  process.exit(1);
}

const pwBytes = Buffer.byteLength(password, "utf8");
if (pwBytes < 12 || pwBytes > 72) {
  console.error(
    "Error: Administrator password must be between 12 and 72 UTF-8 bytes."
  );
  process.exit(1);
}

const allowedRoles = ["STAFF", "MANAGER", "SUPER_ADMIN"];
if (!allowedRoles.includes(roleInput)) {
  console.error(`Error: Role must be one of ${allowedRoles.join(", ")}`);
  process.exit(1);
}

const role = UserRole[roleInput];
const passwordHash = await bcrypt.hash(password, 12);

const user = await prisma.user.upsert({
  where: { email },
  update: {
    name,
    passwordHash,
    role,
    status: "ACTIVE",
    emailVerified: new Date(),
  },
  create: {
    name,
    email,
    passwordHash,
    role,
    status: "ACTIVE",
    emailVerified: new Date(),
  },
  select: {
    id: true,
    email: true,
    name: true,
    role: true,
    status: true,
    emailVerified: true,
  },
});

await prisma.auditLog.create({
  data: {
    eventType: "ADMIN_BOOTSTRAPPED",
    actorUserId: user.id,
    actorRole: user.role,
    targetType: "User",
    targetId: user.id,
    metadataJson: { email: user.email, role: user.role },
  },
});

console.log("Bootstrapped CineVerse administrator:", user);
await prisma.$disconnect();
