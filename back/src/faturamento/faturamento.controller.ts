import {
  Body,
  Controller,
  Delete,
  Get,
  Param,
  ParseIntPipe,
  Patch,
  Post,
  UseGuards,
} from "@nestjs/common";

import { Papeis } from "../auth/decorators/roles.decorator";
import { Public } from "../auth/decorators/public.decorator";
import { JwtAuthGuard } from "../auth/guard/jwt-auth.guard";
import { RolesGuard } from "../auth/guard/roles.guard";
import { Papel } from "../usuario/usuario.service";
import { AtualizarFaturamentoDto } from "./dto/atualizar-faturamento.dto";
import { CriarFaturamentoDto } from "./dto/criar-faturamento.dto";
import { FaturamentoService } from "./faturamento.service";

@Controller(["faturamentos", "financeiros"])
@UseGuards(JwtAuthGuard, RolesGuard)
@Papeis(Papel.Administrador)
export class FaturamentoController {
  constructor(private readonly financeiros: FaturamentoService) {}

  @Post("registrar")
  @Public()
  @Papeis()
  registrar(@Body() body: CriarFaturamentoDto) {
    return this.financeiros.criar(body);
  }

  @Get()
  listar() {
    return this.financeiros.listar();
  }

  @Post()
  criar(@Body() body: CriarFaturamentoDto) {
    return this.financeiros.criar(body);
  }

  @Patch(":id")
  atualizar(
    @Param("id", ParseIntPipe) id: number,
    @Body() body: AtualizarFaturamentoDto,
  ) {
    return this.financeiros.atualizar(id, body);
  }

  @Delete(":id")
  remover(@Param("id", ParseIntPipe) id: number) {
    return this.financeiros.remover(id);
  }
}
