ALTER TABLE "bloco"
ADD COLUMN "status" VARCHAR(20) NOT NULL DEFAULT 'DISPONIVEL';

CREATE INDEX "idx_bloco_status" ON "bloco"("status");
