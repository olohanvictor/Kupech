-- CreateTable
CREATE TABLE "ConversaPech" (
    "id" SERIAL NOT NULL,
    "usuarioId" INTEGER NOT NULL,
    "criadaEm" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
    "atualizadaEm" TIMESTAMP(3) NOT NULL,

    CONSTRAINT "ConversaPech_pkey" PRIMARY KEY ("id")
);

-- CreateTable
CREATE TABLE "MensagemPech" (
    "id" SERIAL NOT NULL,
    "conversaId" INTEGER NOT NULL,
    "papel" TEXT NOT NULL,
    "texto" TEXT NOT NULL,
    "criadaEm" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,

    CONSTRAINT "MensagemPech_pkey" PRIMARY KEY ("id")
);

-- CreateIndex
CREATE UNIQUE INDEX "ConversaPech_usuarioId_key" ON "ConversaPech"("usuarioId");

-- CreateIndex
CREATE INDEX "MensagemPech_conversaId_criadaEm_idx" ON "MensagemPech"("conversaId", "criadaEm");

-- AddForeignKey
ALTER TABLE "ConversaPech" ADD CONSTRAINT "ConversaPech_usuarioId_fkey" FOREIGN KEY ("usuarioId") REFERENCES "Usuario"("id") ON DELETE CASCADE ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "MensagemPech" ADD CONSTRAINT "MensagemPech_conversaId_fkey" FOREIGN KEY ("conversaId") REFERENCES "ConversaPech"("id") ON DELETE CASCADE ON UPDATE CASCADE;
