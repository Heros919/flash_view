import { Module } from "@nestjs/common";
import { ConfigModule } from "@nestjs/config";
import { CacheModule } from "@nestjs/cache-manager";
import { AppController } from "./app.controller";
import { AppService } from "./app.service";
import { AuthModule } from "./auth/auth.module";
import { BlocosModule } from "./Bloco/bloco.module";
import { ChapasModule } from "./chapas/chapas.module";
import { UsuarioModule } from "./usuario/usuario.module";
import { ClienteModule } from "./Cliente/cliente.module";
import { PrismaModule } from "./prisma/prisma.module";
import { VendasModule } from "./vendas/vendas.module";
import { FaturamentoModule } from "./faturamento/faturamento.module";

@Module({
  imports: [
    CacheModule.register({
      isGlobal: true,
      ttl: 60_000,
    }),
    ConfigModule.forRoot({
      isGlobal: true,
      envFilePath: [".env.local", ".env"],
    }),
    PrismaModule,
    AuthModule,
    UsuarioModule,
    BlocosModule,
    ChapasModule,
    ClienteModule,
    VendasModule,
    FaturamentoModule,
  ],
  controllers: [AppController],
  providers: [AppService],
})
export class AppModule {}
