import { Module } from "@nestjs/common";

import { AuthModule } from "../auth/auth.module";
import { PrismaService } from "../prisma/prisma.service";
import { FaturamentoController } from "./faturamento.controller";
import { FaturamentoService } from "./faturamento.service";

@Module({
  imports: [AuthModule],
  controllers: [FaturamentoController],
  providers: [FaturamentoService, PrismaService],
})
export class FaturamentoModule {}
