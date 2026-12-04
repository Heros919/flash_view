import {
  ConflictException,
  ForbiddenException,
  Injectable,
  NotFoundException,
  UnauthorizedException,
} from "@nestjs/common";
import { JwtService } from "@nestjs/jwt";
import * as bcrypt from "bcrypt";
import { randomUUID } from "node:crypto";

import { PrismaService } from "../prisma/prisma.service";
import type { Prisma } from "../generated/prisma/client";
import { PapelConta } from "../generated/prisma/enums";
import { RegistroDto } from "./dto/registro.dto";
import { LoginDto } from "./dto/login.dto";

@Injectable()
export class AuthService {
  constructor(
    private readonly prisma: PrismaService,
    private readonly jwtService: JwtService,
  ) {}

  async registrar(dto: RegistroDto) {
    const papel = dto.papel ?? PapelConta.FUNCIONARIO;

    if (papel !== PapelConta.FUNCIONARIO) {
      throw new ForbiddenException(
        "Somente um administrador pode criar contas Faturamento ou Administrador.",
      );
    }

    const cpf = dto.cpf.replace(/\D/g, "");
    const nome = dto.nome.trim();
    const email = dto.email.trim().toLowerCase();

    if (!/^\d{11}$/.test(cpf)) {
      throw new ConflictException("O CPF deve conter 11 números.");
    }

    const [funcionarioExistente, usuarioExistente, financeiroExistente] =
      await Promise.all([
        this.prisma.funcionario.findFirst({
          where: { OR: [{ email }, { cpf }] },
        }),
        this.prisma.usuario.findFirst({
          where: { OR: [{ email }, { cpf }] },
        }),
        this.prisma.financeiro.findFirst({
          where: { OR: [{ email }, { cpf }] },
        }),
      ]);

    if (funcionarioExistente || usuarioExistente || financeiroExistente) {
      if (
        funcionarioExistente?.email === email ||
        usuarioExistente?.email === email ||
        financeiroExistente?.email === email
      ) {
        throw new ConflictException("Já existe uma conta com este e-mail.");
      }

      throw new ConflictException("Já existe uma conta com este CPF.");
    }

    const senhaHash = await bcrypt.hash(dto.senha, 10);

    const [cliente, admin] = await Promise.all([
      dto.clienteId
        ? this.prisma.cliente.findUnique({ where: { id: dto.clienteId } })
        : this.prisma.cliente.findFirst({
            orderBy: { id: "asc" },
          }),
      this.resolverAdminResponsavel(dto.adminId),
    ]);

    if (!cliente || !admin) {
      throw new NotFoundException(
        "É necessário ter pelo menos um cliente e um administrador cadastrados.",
      );
    }

    const funcionario = await this.prisma.funcionario.create({
      data: {
        id: randomUUID(),
        cpf,
        nome,
        email,
        senha: senhaHash,
        cliente_id: cliente.id,
        admin_id: admin.id,
      },
    });

    return {
      mensagem: "Funcionário cadastrado com sucesso.",
      funcionario: this.dadosPublicos(funcionario),
    };
  }

  listarFuncionariosResponsaveis() {
    return this.prisma.funcionario.findMany({
      where: { ativo: true },
      select: {
        id: true,
        nome: true,
        cliente_id: true,
      },
      orderBy: {
        nome: "asc",
      },
    });
  }

  listarFuncionarios() {
    return this.prisma.funcionario.findMany({
      select: {
        id: true,
        nome: true,
        email: true,
        cliente_id: true,
        ativo: true,
      },
      orderBy: { nome: "asc" },
    });
  }

  async atualizarStatusFuncionario(id: string, ativo: boolean) {
    try {
      return await this.prisma.funcionario.update({
        where: { id },
        data: { ativo },
        select: {
          id: true,
          nome: true,
          email: true,
          cliente_id: true,
          ativo: true,
        },
      });
    } catch (erro) {
      if (
        erro instanceof Error &&
        "code" in erro &&
        erro.code === "P2025"
      ) {
        throw new NotFoundException("Funcionário não encontrado.");
      }

      throw erro;
    }
  }

  async bootstrapAdministrador(dto: RegistroDto) {
    const cpf = dto.cpf.replace(/\D/g, "");
    const nome = dto.nome.trim();
    const email = dto.email.trim().toLowerCase();

    if (!/^\d{11}$/.test(cpf)) {
      throw new ConflictException("O CPF deve conter 11 números.");
    }

    const data = {
      cpf,
      nome,
      email,
      senha_hash: await bcrypt.hash(dto.senha, 10),
      papel: PapelConta.ADMINISTRADOR,
      ativo: true,
    };

    const usuario = await this.prisma.$transaction(
      async (tx) => {
        const contaExistente = await tx.usuario.findFirst({
          where: {
            papel: PapelConta.ADMINISTRADOR,
            ativo: true,
          },
          orderBy: { id: "asc" },
        });

        if (contaExistente) {
          throw new ConflictException(
            "Um administrador já está configurado. Use o acesso existente.",
          );
        }

        const [
          funcionarioComEmail,
          funcionarioComCpf,
          financeiroComEmail,
          financeiroComCpf,
          usuarioComEmail,
          usuarioComCpf,
        ] = await Promise.all([
          tx.funcionario.findFirst({ where: { email } }),
          tx.funcionario.findFirst({ where: { cpf } }),
          tx.financeiro.findFirst({ where: { email } }),
          tx.financeiro.findFirst({ where: { cpf } }),
          tx.usuario.findFirst({ where: { email } }),
          tx.usuario.findFirst({ where: { cpf } }),
        ]);

        if (
          funcionarioComEmail ||
          funcionarioComCpf ||
          financeiroComEmail ||
          financeiroComCpf
        ) {
          throw new ConflictException(
            funcionarioComEmail || financeiroComEmail
              ? "Já existe uma conta com este e-mail."
              : "Já existe uma conta com este CPF.",
          );
        }

        if (usuarioComEmail || usuarioComCpf) {
          throw new ConflictException(
            usuarioComEmail
              ? "Já existe uma conta com este e-mail."
              : "Já existe uma conta com este CPF.",
          );
        }

        const criado = await tx.usuario.create({ data });
        await this.sincronizarAdminComUsuario(criado, tx);
        return criado;
      },
      { isolationLevel: "Serializable" },
    );

    return {
      mensagem: "Acesso do Administrador configurado com sucesso.",
      usuario: this.dadosPublicosUsuario(usuario),
    };
  }

  async statusCadastroAdministrador() {
    const administrador = await this.prisma.usuario.findFirst({
      where: {
        papel: PapelConta.ADMINISTRADOR,
        ativo: true,
      },
      select: { id: true },
    });

    return {
      configuracaoDisponivel: !administrador,
    };
  }

  private async sincronizarAdminComUsuario(
    usuario: {
      id: number;
      nome: string;
      email: string;
      cpf: string;
    },
    banco: Pick<Prisma.TransactionClient, "admin"> = this.prisma,
  ) {
    const senhaPadrao = await bcrypt.hash(`${usuario.email}:${usuario.id}`, 10);

    await banco.admin.upsert({
      where: { email: usuario.email },
      update: { nome: usuario.nome },
      create: {
        nome: usuario.nome,
        email: usuario.email,
        senha: senhaPadrao,
      },
    });
  }

  private async resolverAdminResponsavel(adminId?: number) {
    if (adminId) {
      return this.prisma.admin.findUnique({ where: { id: adminId } });
    }

    const adminExistente = await this.prisma.admin.findFirst({
      orderBy: { id: "asc" },
    });

    if (adminExistente) {
      return adminExistente;
    }

    const usuarioAdministrador = await this.prisma.usuario.findFirst({
      where: {
        papel: PapelConta.ADMINISTRADOR,
        ativo: true,
      },
      orderBy: { id: "asc" },
    });

    if (!usuarioAdministrador) {
      return null;
    }

    return this.prisma.admin.upsert({
      where: { email: usuarioAdministrador.email },
      update: { nome: usuarioAdministrador.nome },
      create: {
        nome: usuarioAdministrador.nome,
        email: usuarioAdministrador.email,
        senha: await bcrypt.hash(
          `${usuarioAdministrador.email}:${usuarioAdministrador.id}`,
          10,
        ),
      },
    });
  }

  async login(dto: LoginDto) {
    const email = dto.email.trim().toLowerCase();

    const funcionario = await this.prisma.funcionario.findUnique({
      where: { email },
    });

    if (funcionario) {
      if (!funcionario.ativo) {
        throw new UnauthorizedException("E-mail ou senha inválidos.");
      }

      const senhaValida = await bcrypt.compare(dto.senha, funcionario.senha);

      if (!senhaValida) {
        throw new UnauthorizedException("E-mail ou senha inválidos.");
      }

      const payload = {
        sub: funcionario.id,
        tipoConta: "funcionario",
        papel: PapelConta.FUNCIONARIO,
        email: funcionario.email,
        cliente_id: funcionario.cliente_id,
        admin_id: funcionario.admin_id,
      };

      return {
        access_token: await this.jwtService.signAsync(payload),
        funcionario: this.dadosPublicos(funcionario),
      };
    }

    const usuario = await this.prisma.usuario.findUnique({
      where: { email },
    });

    if (!usuario || !usuario.ativo) {
      const financeiro = await this.prisma.financeiro.findUnique({
        where: { email },
      });

      if (!financeiro || !financeiro.ativo) {
        throw new UnauthorizedException("E-mail ou senha inválidos.");
      }

      const senhaFinanceiroValida = await bcrypt.compare(
        dto.senha,
        financeiro.senha_hash,
      );

      if (!senhaFinanceiroValida) {
        throw new UnauthorizedException("E-mail ou senha inválidos.");
      }

      const payloadFinanceiro = {
        sub: String(financeiro.id),
        tipoConta: "financeiro",
        papel: PapelConta.FINANCEIRO,
        email: financeiro.email,
      };

      return {
        access_token: await this.jwtService.signAsync(payloadFinanceiro),
        faturamento: this.dadosPublicosFinanceiro(financeiro),
        financeiro: this.dadosPublicosFinanceiro(financeiro),
      };
    }

    const senhaValida = await bcrypt.compare(dto.senha, usuario.senha_hash);

    if (!senhaValida) {
      throw new UnauthorizedException("E-mail ou senha inválidos.");
    }

    const payload = {
      sub: String(usuario.id),
      tipoConta: "usuario",
      papel: usuario.papel,
      email: usuario.email,
    };

    return {
      access_token: await this.jwtService.signAsync(payload),
      usuario: this.dadosPublicosUsuario(usuario),
    };
  }

  async validarUsuario(email: string, senha: string) {
    const funcionario = await this.prisma.funcionario.findUnique({
      where: {
        email: email.trim().toLowerCase(),
      },
    });

    if (!funcionario) {
      return null;
    }

    if (!funcionario.ativo) {
      return null;
    }

    const senhaValida = await bcrypt.compare(senha, funcionario.senha);

    if (!senhaValida) {
      return null;
    }

    return this.dadosPublicos(funcionario);
  }

  private dadosPublicos(funcionario: {
    id: string;
    cpf: string | null;
    nome: string;
    email: string;
    cliente_id: number;
    admin_id: number;
  }) {
    return {
      id: funcionario.id,
      cpf: funcionario.cpf,
      nome: funcionario.nome,
      email: funcionario.email,
      cliente_id: funcionario.cliente_id,
      admin_id: funcionario.admin_id,
      papel: PapelConta.FUNCIONARIO,
    };
  }

  private dadosPublicosUsuario(usuario: {
    id: number;
    cpf: string;
    nome: string;
    email: string;
    ativo: boolean;
    papel: PapelConta;
  }) {
    return {
      id: usuario.id,
      cpf: usuario.cpf,
      nome: usuario.nome,
      email: usuario.email,
      ativo: usuario.ativo,
      papel: usuario.papel,
    };
  }

  private dadosPublicosFinanceiro(financeiro: {
    id: number;
    cpf: string;
    nome: string;
    email: string;
    ativo: boolean;
  }) {
    return {
      id: financeiro.id,
      cpf: financeiro.cpf,
      nome: financeiro.nome,
      email: financeiro.email,
      ativo: financeiro.ativo,
      papel: PapelConta.FINANCEIRO,
    };
  }
}
