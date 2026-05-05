-- CreateEnum
CREATE TYPE "Handedness" AS ENUM ('LEFT', 'RIGHT', 'AMBI');

-- CreateEnum
CREATE TYPE "SubtestType" AS ENUM ('MATRIX', 'SPATIAL', 'NUMERICAL', 'VERBAL', 'WORKING_MEMORY', 'PROCESSING_SPEED');

-- CreateEnum
CREATE TYPE "AttemptStatus" AS ENUM ('IN_PROGRESS', 'COMPLETED', 'ABANDONED', 'FLAGGED');

-- CreateEnum
CREATE TYPE "ItemSourceType" AS ENUM ('PROCEDURAL', 'BANK', 'AI');

-- CreateEnum
CREATE TYPE "AttemptEventKind" AS ENUM ('FULLSCREEN_EXIT', 'FULLSCREEN_REENTER', 'TAB_BLUR', 'TAB_FOCUS', 'PASTE_BLOCKED', 'CONTEXT_MENU_BLOCKED', 'DEVTOOLS_HEURISTIC', 'HEARTBEAT');

-- CreateTable
CREATE TABLE "User" (
    "id" TEXT NOT NULL,
    "email" TEXT,
    "emailVerified" TIMESTAMP(3),
    "name" TEXT,
    "image" TEXT,
    "ageYears" INTEGER,
    "handedness" "Handedness",
    "primaryLocale" TEXT NOT NULL DEFAULT 'en',
    "lockedUntil" TIMESTAMP(3),
    "createdAt" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
    "updatedAt" TIMESTAMP(3) NOT NULL,

    CONSTRAINT "User_pkey" PRIMARY KEY ("id")
);

-- CreateTable
CREATE TABLE "Account" (
    "id" TEXT NOT NULL,
    "userId" TEXT NOT NULL,
    "type" TEXT NOT NULL,
    "provider" TEXT NOT NULL,
    "providerAccountId" TEXT NOT NULL,
    "refresh_token" TEXT,
    "access_token" TEXT,
    "expires_at" INTEGER,
    "token_type" TEXT,
    "scope" TEXT,
    "id_token" TEXT,
    "session_state" TEXT,

    CONSTRAINT "Account_pkey" PRIMARY KEY ("id")
);

-- CreateTable
CREATE TABLE "Session" (
    "id" TEXT NOT NULL,
    "sessionToken" TEXT NOT NULL,
    "userId" TEXT NOT NULL,
    "expires" TIMESTAMP(3) NOT NULL,

    CONSTRAINT "Session_pkey" PRIMARY KEY ("id")
);

-- CreateTable
CREATE TABLE "VerificationToken" (
    "identifier" TEXT NOT NULL,
    "token" TEXT NOT NULL,
    "expires" TIMESTAMP(3) NOT NULL
);

-- CreateTable
CREATE TABLE "TestAttempt" (
    "id" TEXT NOT NULL,
    "userId" TEXT,
    "guestSessionId" TEXT,
    "locale" TEXT NOT NULL DEFAULT 'en',
    "ageAtAttempt" INTEGER,
    "handedness" "Handedness",
    "status" "AttemptStatus" NOT NULL DEFAULT 'IN_PROGRESS',
    "fullscreenExits" INTEGER NOT NULL DEFAULT 0,
    "tabBlurs" INTEGER NOT NULL DEFAULT 0,
    "pasteAttempts" INTEGER NOT NULL DEFAULT 0,
    "flagged" BOOLEAN NOT NULL DEFAULT false,
    "flagReason" TEXT,
    "deviceInfo" JSONB,
    "compositeIQ" DOUBLE PRECISION,
    "compositeIQLow" DOUBLE PRECISION,
    "compositeIQHigh" DOUBLE PRECISION,
    "percentile" DOUBLE PRECISION,
    "startedAt" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
    "completedAt" TIMESTAMP(3),

    CONSTRAINT "TestAttempt_pkey" PRIMARY KEY ("id")
);

-- CreateTable
CREATE TABLE "SubtestResult" (
    "id" TEXT NOT NULL,
    "attemptId" TEXT NOT NULL,
    "subtestType" "SubtestType" NOT NULL,
    "startedAt" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
    "completedAt" TIMESTAMP(3),
    "rawScore" DOUBLE PRECISION,
    "standardScore" DOUBLE PRECISION,
    "theta" DOUBLE PRECISION,
    "thetaSE" DOUBLE PRECISION,
    "itemsAdministered" INTEGER NOT NULL DEFAULT 0,

    CONSTRAINT "SubtestResult_pkey" PRIMARY KEY ("id")
);

-- CreateTable
CREATE TABLE "ItemResponse" (
    "id" TEXT NOT NULL,
    "subtestResultId" TEXT NOT NULL,
    "itemSourceType" "ItemSourceType" NOT NULL,
    "bankItemId" TEXT,
    "itemSnapshot" JSONB NOT NULL,
    "servedAt" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
    "deadlineAt" TIMESTAMP(3),
    "answeredAt" TIMESTAMP(3),
    "userAnswer" JSONB,
    "isCorrect" BOOLEAN,
    "timedOut" BOOLEAN NOT NULL DEFAULT false,
    "difficultyB" DOUBLE PRECISION NOT NULL,

    CONSTRAINT "ItemResponse_pkey" PRIMARY KEY ("id")
);

-- CreateTable
CREATE TABLE "QuestionBankItem" (
    "id" TEXT NOT NULL,
    "domain" "SubtestType" NOT NULL,
    "subtype" TEXT NOT NULL,
    "locale" TEXT NOT NULL DEFAULT 'en',
    "content" JSONB NOT NULL,
    "correctAnswer" JSONB NOT NULL,
    "distractors" JSONB NOT NULL,
    "difficultyB" DOUBLE PRECISION NOT NULL,
    "timesServed" INTEGER NOT NULL DEFAULT 0,
    "timesCorrect" INTEGER NOT NULL DEFAULT 0,
    "active" BOOLEAN NOT NULL DEFAULT true,
    "lastCalibratedAt" TIMESTAMP(3),
    "createdAt" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
    "updatedAt" TIMESTAMP(3) NOT NULL,

    CONSTRAINT "QuestionBankItem_pkey" PRIMARY KEY ("id")
);

-- CreateTable
CREATE TABLE "AttemptEvent" (
    "id" TEXT NOT NULL,
    "attemptId" TEXT NOT NULL,
    "kind" "AttemptEventKind" NOT NULL,
    "occurredAt" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
    "meta" JSONB,

    CONSTRAINT "AttemptEvent_pkey" PRIMARY KEY ("id")
);

-- CreateTable
CREATE TABLE "NormTable" (
    "id" TEXT NOT NULL,
    "domain" "SubtestType",
    "version" TEXT NOT NULL DEFAULT 'v1-synthetic',
    "generatedAt" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
    "points" JSONB NOT NULL,
    "isComposite" BOOLEAN NOT NULL DEFAULT false,

    CONSTRAINT "NormTable_pkey" PRIMARY KEY ("id")
);

-- CreateIndex
CREATE UNIQUE INDEX "User_email_key" ON "User"("email");

-- CreateIndex
CREATE UNIQUE INDEX "Account_provider_providerAccountId_key" ON "Account"("provider", "providerAccountId");

-- CreateIndex
CREATE UNIQUE INDEX "Session_sessionToken_key" ON "Session"("sessionToken");

-- CreateIndex
CREATE UNIQUE INDEX "VerificationToken_token_key" ON "VerificationToken"("token");

-- CreateIndex
CREATE UNIQUE INDEX "VerificationToken_identifier_token_key" ON "VerificationToken"("identifier", "token");

-- CreateIndex
CREATE INDEX "TestAttempt_userId_idx" ON "TestAttempt"("userId");

-- CreateIndex
CREATE INDEX "TestAttempt_guestSessionId_idx" ON "TestAttempt"("guestSessionId");

-- CreateIndex
CREATE INDEX "TestAttempt_status_idx" ON "TestAttempt"("status");

-- CreateIndex
CREATE INDEX "SubtestResult_attemptId_idx" ON "SubtestResult"("attemptId");

-- CreateIndex
CREATE UNIQUE INDEX "SubtestResult_attemptId_subtestType_key" ON "SubtestResult"("attemptId", "subtestType");

-- CreateIndex
CREATE INDEX "ItemResponse_subtestResultId_idx" ON "ItemResponse"("subtestResultId");

-- CreateIndex
CREATE INDEX "ItemResponse_bankItemId_idx" ON "ItemResponse"("bankItemId");

-- CreateIndex
CREATE INDEX "QuestionBankItem_domain_locale_active_idx" ON "QuestionBankItem"("domain", "locale", "active");

-- CreateIndex
CREATE INDEX "QuestionBankItem_domain_difficultyB_idx" ON "QuestionBankItem"("domain", "difficultyB");

-- CreateIndex
CREATE INDEX "AttemptEvent_attemptId_occurredAt_idx" ON "AttemptEvent"("attemptId", "occurredAt");

-- CreateIndex
CREATE UNIQUE INDEX "NormTable_domain_version_isComposite_key" ON "NormTable"("domain", "version", "isComposite");

-- AddForeignKey
ALTER TABLE "Account" ADD CONSTRAINT "Account_userId_fkey" FOREIGN KEY ("userId") REFERENCES "User"("id") ON DELETE CASCADE ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "Session" ADD CONSTRAINT "Session_userId_fkey" FOREIGN KEY ("userId") REFERENCES "User"("id") ON DELETE CASCADE ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "TestAttempt" ADD CONSTRAINT "TestAttempt_userId_fkey" FOREIGN KEY ("userId") REFERENCES "User"("id") ON DELETE CASCADE ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "SubtestResult" ADD CONSTRAINT "SubtestResult_attemptId_fkey" FOREIGN KEY ("attemptId") REFERENCES "TestAttempt"("id") ON DELETE CASCADE ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "ItemResponse" ADD CONSTRAINT "ItemResponse_subtestResultId_fkey" FOREIGN KEY ("subtestResultId") REFERENCES "SubtestResult"("id") ON DELETE CASCADE ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "ItemResponse" ADD CONSTRAINT "ItemResponse_bankItemId_fkey" FOREIGN KEY ("bankItemId") REFERENCES "QuestionBankItem"("id") ON DELETE SET NULL ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "AttemptEvent" ADD CONSTRAINT "AttemptEvent_attemptId_fkey" FOREIGN KEY ("attemptId") REFERENCES "TestAttempt"("id") ON DELETE CASCADE ON UPDATE CASCADE;
