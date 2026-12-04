import { Body, Controller, Get, Post, Query, UseGuards } from "@nestjs/common";
import { ClienteService } from "./cliente.service";
import { Papeis } from "../auth/decorators/roles.decorator";
import { Papel } from "../usuario/usuario.service";
import { CreatCliente } from "./dto/criar-cliente.dto";
import { JwtAuthGuard } from "../auth/guard/jwt-auth.guard";
import { RolesGuard } from "../auth/guard/roles.guard";
import { ApiBearerAuth, ApiTags } from "@nestjs/swagger";

@Controller("cliente")
@ApiTags("Clientes")
@ApiBearerAuth("access-token")
export class ClienteController {
  constructor(private readonly clienteservice: ClienteService) {}

  @Papeis(Papel.Financeiro)
  @UseGuards(JwtAuthGuard, RolesGuard)
  @Post()
  criar(@Body() body: CreatCliente) {
    return this.clienteservice.criarCliente(body);
  }

  @Papeis(Papel.Administrador, Papel.Financeiro, Papel.Funcionario)
  @UseGuards(JwtAuthGuard, RolesGuard)
  @Get("buscar")
  buscar(@Query("busca") busca?: string) {
    return this.clienteservice.buscar(busca);
  }

  @Papeis(Papel.Administrador, Papel.Financeiro)
  @UseGuards(JwtAuthGuard, RolesGuard)
  @Get()
  listar() {
    return this.clienteservice.listar();
  }
}
