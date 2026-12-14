-- CreateEnum
CREATE TYPE "PiNetwork" AS ENUM ('TESTNET', 'MAINNET');

-- AlterTable
ALTER TABLE "Quest" ADD COLUMN "network" "PiNetwork" NOT NULL DEFAULT 'TESTNET';
