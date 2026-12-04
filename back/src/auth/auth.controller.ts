import {
  Body,
  Controller,
  Get,
  HttpCode,
  HttpStatus,
  Param,
  Patch,
  Post,
  UseGuards,
} from "@nestjs/common";

import { AuthService } from "./auth.service";
import { JwtAuthGuard } from "./guard/jwt-auth.guard";
import { RolesGuard } from "./guard/roles.guard";
import { Papeis } from "./decorators/roles.decorator";
import { RegistroDto } from "./dto/registro.dto";
import { LoginDto } from "./dto/login.dto";
import { AtualizarStatusFuncionarioDto } from "./dto/atualizar-status-funcionario.dto";
import { Papel } from "../usuario/usuario.service";
import { ApiBearerAuth, ApiTags } from "@nestjs/swagger";

@Controller("auth")
@ApiTags("Autenticação")
export class AuthController {
  constructor(private readonly authService: AuthService) {}

  @Post("registrar")
  registrar(@Body() dto: RegistroDto) {
    return this.authService.registrar(dto);
  }

  @Get("funcionarios-responsaveis")
  @ApiBearerAuth("access-token")
  @Papeis(Papel.Administrador, Papel.Financeiro)
  @UseGuards(JwtAuthGuard, RolesGuard)
  listarFuncionariosResponsaveis() {
    return this.authService.listarFuncionariosResponsaveis();
  }

  @Get("funcionarios")
  @ApiBearerAuth("access-token")
  @Papeis(Papel.Administrador)
  @UseGuards(JwtAuthGuard, RolesGuard)
  listarFuncionarios() {
    return this.authService.listarFuncionarios();
  }

  @Patch("funcionarios/:id")
  @ApiBearerAuth("access-token")
  @Papeis(Papel.Administrador)
  @UseGuards(JwtAuthGuard, RolesGuard)
  atualizarStatusFuncionario(
    @Param("id") id: string,
    @Body() dto: AtualizarStatusFuncionarioDto,
  ) {
    return this.authService.atualizarStatusFuncionario(id, dto.ativo);
  }

  @Post("bootstrap-admin")
  bootstrapAdmin(@Body() dto: RegistroDto) {
    return this.authService.bootstrapAdministrador(dto);
  }

  @Get("admin-status")
  adminStatus() {
    return this.authService.statusCadastroAdministrador();
  }

  @Post("login")
  @HttpCode(HttpStatus.OK)
  login(@Body() dto: LoginDto) {
    return this.authService.login(dto);
  }
}
