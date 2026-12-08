-- CreateEnum
CREATE TYPE "UserRole" AS ENUM ('CUSTOMER', 'STAFF', 'MANAGER', 'SUPER_ADMIN');

-- CreateEnum
CREATE TYPE "AccountStatus" AS ENUM ('ACTIVE', 'SUSPENDED');

-- CreateEnum
CREATE TYPE "TicketStatus" AS ENUM ('VALID', 'CHECKED_IN', 'CANCELLED');

-- AlterEnum
ALTER TYPE "SeatStatus" ADD VALUE 'BLOCKED';

-- AlterTable
ALTER TABLE "AuditLog" ADD COLUMN     "actorRole" TEXT,
ADD COLUMN     "actorUserId" TEXT,
ADD COLUMN     "ipAddress" TEXT,
ADD COLUMN     "targetId" TEXT,
ADD COLUMN     "targetType" TEXT;

-- AlterTable
ALTER TABLE "Movie" ADD COLUMN     "archivedAt" TIMESTAMP(3),
ADD COLUMN     "displayOrder" INTEGER NOT NULL DEFAULT 0,
ADD COLUMN     "runtimeMinutes" INTEGER NOT NULL DEFAULT 150;

-- AlterTable
ALTER TABLE "Screening" ADD COLUMN     "endTime" TEXT NOT NULL DEFAULT '20:30',
ADD COLUMN     "format" TEXT NOT NULL DEFAULT 'IMAX / Laser';

-- AlterTable
ALTER TABLE "Ticket" ADD COLUMN     "cancelledAt" TIMESTAMP(3),
ADD COLUMN     "checkedInByUserId" TEXT,
ADD COLUMN     "status" "TicketStatus" NOT NULL DEFAULT 'VALID';

-- AlterTable
ALTER TABLE "User" ADD COLUMN     "mfaEnabled" BOOLEAN NOT NULL DEFAULT false,
ADD COLUMN     "mfaSecretEnc" TEXT,
ADD COLUMN     "mfaVerifiedAt" TIMESTAMP(3),
ADD COLUMN     "role" "UserRole" NOT NULL DEFAULT 'CUSTOMER',
ADD COLUMN     "status" "AccountStatus" NOT NULL DEFAULT 'ACTIVE';

-- AlterTable
ALTER TABLE "UserSession" ADD COLUMN     "mfaVerified" BOOLEAN NOT NULL DEFAULT false;

-- CreateTable
CREATE TABLE "CinemaSettings" (
    "id" TEXT NOT NULL DEFAULT 'default',
    "cinemaName" TEXT NOT NULL DEFAULT 'CineVerse Grand',
    "contactEmail" TEXT NOT NULL DEFAULT 'concierge@cineverse.demo',
    "contactPhone" TEXT NOT NULL DEFAULT '+91 22 4000 1900',
    "timezone" TEXT NOT NULL DEFAULT 'Asia/Kolkata',
    "holdDurationMinutes" INTEGER NOT NULL DEFAULT 5,
    "demoFeePaise" INTEGER NOT NULL DEFAULT 2900,
    "maxSeatsPerBooking" INTEGER NOT NULL DEFAULT 10,
    "cancellationPolicy" TEXT NOT NULL DEFAULT 'Demo reservations may be cancelled by authorized staff or managers prior to screening start.',
    "updatedByUserId" TEXT,
    "updatedAt" TIMESTAMP(3) NOT NULL,

    CONSTRAINT "CinemaSettings_pkey" PRIMARY KEY ("id")
);

-- CreateIndex
CREATE INDEX "AuditLog_actorUserId_createdAt_idx" ON "AuditLog"("actorUserId", "createdAt");
