ALTER TABLE "venda_item"
  ALTER COLUMN "produto_servico_id" DROP NOT NULL,
  ADD COLUMN "bloco_id" VARCHAR(100),
  ADD COLUMN "chapa_id" VARCHAR(100);

CREATE INDEX "idx_venda_item_bloco_id" ON "venda_item"("bloco_id");
CREATE INDEX "idx_venda_item_chapa_id" ON "venda_item"("chapa_id");

ALTER TABLE "venda_item"
  ADD CONSTRAINT "fk_venda_item_bloco"
  FOREIGN KEY ("bloco_id") REFERENCES "bloco"("id")
  ON DELETE RESTRICT ON UPDATE CASCADE;

ALTER TABLE "venda_item"
  ADD CONSTRAINT "fk_venda_item_chapa"
  FOREIGN KEY ("chapa_id") REFERENCES "chapa"("id")
  ON DELETE RESTRICT ON UPDATE CASCADE;
