jest.mock("@nestjs/jwt", () => ({
  JwtService: class JwtService {},
}));
jest.mock("../prisma/prisma.service", () => ({
  PrismaService: class PrismaService {},
}));

import { Test, TestingModule } from "@nestjs/testing";
import {
  ConflictException,
  ForbiddenException,
  UnauthorizedException,
} from "@nestjs/common";
import { JwtService } from "@nestjs/jwt";
import * as bcrypt from "bcrypt";
import { PapelConta } from "../generated/prisma/enums";
import { PrismaService } from "../prisma/prisma.service";
import { AuthService } from "./auth.service";

describe("AuthService privileged accounts", () => {
  let service: AuthService;
  let prisma: {
    funcionario: {
      findFirst: jest.Mock;
      findMany: jest.Mock;
      findUnique: jest.Mock;
      create: jest.Mock;
      update: jest.Mock;
    };
    usuario: {
      findFirst: jest.Mock;
      findUnique: jest.Mock;
      create: jest.Mock;
      update: jest.Mock;
    };
    financeiro: {
      findFirst: jest.Mock;
      findUnique: jest.Mock;
      create: jest.Mock;
      update: jest.Mock;
    };
    cliente: { findFirst: jest.Mock; findUnique: jest.Mock };
    admin: { findFirst: jest.Mock; findUnique: jest.Mock; upsert: jest.Mock };
    $transaction: jest.Mock;
  };
  let signAsync: jest.Mock;

  beforeEach(async () => {
    prisma = {
      funcionario: {
        findFirst: jest.fn().mockResolvedValue(null),
        findMany: jest.fn().mockResolvedValue([]),
        findUnique: jest.fn().mockResolvedValue(null),
        create: jest.fn(),
        update: jest.fn(),
      },
      usuario: {
        findFirst: jest.fn().mockResolvedValue(null),
        findUnique: jest.fn().mockResolvedValue(null),
        create: jest.fn(),
        update: jest.fn(),
      },
      financeiro: {
        findFirst: jest.fn().mockResolvedValue(null),
        findUnique: jest.fn().mockResolvedValue(null),
        create: jest.fn(),
        update: jest.fn(),
      },
      cliente: { findFirst: jest.fn(), findUnique: jest.fn() },
      admin: { findFirst: jest.fn(), findUnique: jest.fn(), upsert: jest.fn() },
      $transaction: jest.fn((callback) => callback(prisma)),
    };
    signAsync = jest.fn().mockResolvedValue("token");

    const module: TestingModule = await Test.createTestingModule({
      providers: [
        AuthService,
        { provide: PrismaService, useValue: prisma },
        { provide: JwtService, useValue: { signAsync } },
      ],
    }).compile();

    service = module.get<AuthService>(AuthService);
  });

  it.each([PapelConta.ADMINISTRADOR, PapelConta.FINANCEIRO])(
    "does not allow public registration as %s",
    async (papel) => {
      await expect(
        service.registrar({
          cpf: "12345678901",
          nome: "Pessoa Teste",
          email: "Pessoa@exemplo.com",
          senha: "senha-segura",
          papel,
        }),
      ).rejects.toBeInstanceOf(ForbiddenException);

      expect(prisma.usuario.create).not.toHaveBeenCalled();
      expect(prisma.funcionario.create).not.toHaveBeenCalled();
    },
  );

  it("uses the selected client and admin when creating an employee", async () => {
    prisma.cliente.findUnique.mockResolvedValue({ id: 7 });
    prisma.admin.findUnique.mockResolvedValue({ id: 3 });
    prisma.funcionario.create.mockResolvedValue({
      id: "funcionario-1",
      cpf: "12345678901",
      nome: "Pessoa Teste",
      email: "pessoa@exemplo.com",
      cliente_id: 7,
      admin_id: 3,
    });

    await expect(
      service.registrar({
        cpf: "12345678901",
        nome: "Pessoa Teste",
        email: "pessoa@exemplo.com",
        senha: "senha-segura",
        clienteId: 7,
        adminId: 3,
      }),
    ).resolves.toMatchObject({
      funcionario: {
        cliente_id: 7,
        admin_id: 3,
      },
    });

    expect(prisma.cliente.findUnique).toHaveBeenCalledWith({
      where: { id: 7 },
    });
    expect(prisma.admin.findUnique).toHaveBeenCalledWith({ where: { id: 3 } });
  });

  it("lists employee IDs and names for responsible selection", async () => {
    const funcionarios = [
      { id: "funcionario-1", nome: "Pessoa Teste", cliente_id: 7 },
    ];
    prisma.funcionario.findMany.mockResolvedValue(funcionarios);

    await expect(service.listarFuncionariosResponsaveis()).resolves.toEqual(
      funcionarios,
    );
    expect(prisma.funcionario.findMany).toHaveBeenCalledWith({
      where: { ativo: true },
      select: { id: true, nome: true, cliente_id: true },
      orderBy: { nome: "asc" },
    });
  });

  it("lists employee accounts with their active status for administrators", async () => {
    const funcionarios = [
      {
        id: "funcionario-1",
        nome: "Pessoa Teste",
        email: "pessoa@exemplo.com",
        cliente_id: 7,
        ativo: false,
      },
    ];
    prisma.funcionario.findMany.mockResolvedValue(funcionarios);

    await expect(service.listarFuncionarios()).resolves.toEqual(funcionarios);
    expect(prisma.funcionario.findMany).toHaveBeenCalledWith({
      select: {
        id: true,
        nome: true,
        email: true,
        cliente_id: true,
        ativo: true,
      },
      orderBy: { nome: "asc" },
    });
  });

  it("updates an employee active status", async () => {
    prisma.funcionario.update.mockResolvedValue({
      id: "funcionario-1",
      nome: "Pessoa Teste",
      email: "pessoa@exemplo.com",
      cliente_id: 7,
      ativo: false,
    });

    await expect(
      service.atualizarStatusFuncionario("funcionario-1", false),
    ).resolves.toMatchObject({ ativo: false });
    expect(prisma.funcionario.update).toHaveBeenCalledWith({
      where: { id: "funcionario-1" },
      data: { ativo: false },
      select: {
        id: true,
        nome: true,
        email: true,
        cliente_id: true,
        ativo: true,
      },
    });
  });

  it("creates the first administrator", async () => {
    prisma.usuario.create.mockImplementation(({ data }) =>
      Promise.resolve({
        id: 1,
        cpf: data.cpf,
        nome: data.nome,
        email: data.email,
        ativo: true,
        papel: data.papel,
      }),
    );

    await expect(
      service.bootstrapAdministrador({
        cpf: "12345678901",
        nome: "Admin Inicial",
        email: "admin@exemplo.com",
        senha: "senha-segura",
      }),
    ).resolves.toMatchObject({
      usuario: {
        id: 1,
        papel: PapelConta.ADMINISTRADOR,
        email: "admin@exemplo.com",
      },
    });
    expect(prisma.usuario.create.mock.calls[0][0].data).not.toHaveProperty(
      "id",
    );
    expect(prisma.$transaction).toHaveBeenCalledWith(
      expect.any(Function),
      { isolationLevel: "Serializable" },
    );
  });

  it("rejects public setup when an administrator already exists", async () => {
    prisma.usuario.findFirst.mockResolvedValue({
      id: 8,
      papel: PapelConta.ADMINISTRADOR,
      ativo: true,
    });

    await expect(
      service.bootstrapAdministrador({
        cpf: "12345678901",
        nome: "Novo Admin",
        email: "novo@exemplo.com",
        senha: "senha-segura",
      }),
    ).rejects.toBeInstanceOf(ConflictException);
    expect(prisma.usuario.create).not.toHaveBeenCalled();
    expect(prisma.usuario.update).not.toHaveBeenCalled();
  });

  it("creates the admin registry row used by employee links during bootstrap", async () => {
    prisma.usuario.create.mockResolvedValue({
      id: 15,
      cpf: "12345678901",
      nome: "Admin Inicial",
      email: "admin@exemplo.com",
      ativo: true,
      papel: PapelConta.ADMINISTRADOR,
    });
    prisma.admin.upsert.mockResolvedValue({
      id: 7,
      nome: "Admin Inicial",
      email: "admin@exemplo.com",
      senha: "hash",
    });

    await service.bootstrapAdministrador({
      cpf: "12345678901",
      nome: "Admin Inicial",
      email: "admin@exemplo.com",
      senha: "senha-segura",
    });

    expect(prisma.admin.upsert).toHaveBeenCalledWith(
      expect.objectContaining({
        where: { email: "admin@exemplo.com" },
        create: expect.objectContaining({
          nome: "Admin Inicial",
          email: "admin@exemplo.com",
        }),
      }),
    );
  });

  it("reports whether the initial administrator setup is available", async () => {
    prisma.usuario.findFirst.mockResolvedValueOnce(null);
    await expect(service.statusCadastroAdministrador()).resolves.toEqual({
      configuracaoDisponivel: true,
    });

    prisma.usuario.findFirst.mockResolvedValueOnce({ id: 8 });
    await expect(service.statusCadastroAdministrador()).resolves.toEqual({
      configuracaoDisponivel: false,
    });
  });

  it("returns an employee's own ID after login", async () => {
    const senha = "senha-segura";
    const senhaHash = await bcrypt.hash(senha, 10);
    prisma.funcionario.findUnique.mockResolvedValue({
      id: "funcionario-id",
      cpf: "12345678901",
      nome: "Funcionário",
      email: "funcionario@exemplo.com",
      senha: senhaHash,
      cliente_id: 7,
      admin_id: 1,
      ativo: true,
    });

    const resultado = await service.login({
      email: "funcionario@exemplo.com",
      senha,
    });

    expect(signAsync).toHaveBeenCalledWith(
      expect.objectContaining({
        sub: "funcionario-id",
        papel: PapelConta.FUNCIONARIO,
      }),
    );
    expect(resultado).toMatchObject({
      funcionario: {
        id: "funcionario-id",
        papel: PapelConta.FUNCIONARIO,
      },
    });
  });

  it("rejects login for a deactivated employee", async () => {
    prisma.funcionario.findUnique.mockResolvedValue({
      id: "funcionario-id",
      cpf: "12345678901",
      nome: "Funcionário",
      email: "funcionario@exemplo.com",
      senha: "hash",
      cliente_id: 7,
      admin_id: 1,
      ativo: false,
    });

    await expect(
      service.login({
        email: "funcionario@exemplo.com",
        senha: "senha-segura",
      }),
    ).rejects.toBeInstanceOf(UnauthorizedException);
    expect(signAsync).not.toHaveBeenCalled();
  });

  it("authenticates a finance account from its dedicated table", async () => {
    const senha = "senha-segura";
    const senhaHash = await bcrypt.hash(senha, 10);
    prisma.financeiro.findUnique.mockResolvedValue({
      id: 1,
      cpf: "12345678901",
      nome: "Pessoa Teste",
      email: "pessoa@exemplo.com",
      ativo: true,
      senha_hash: senhaHash,
    });

    const resultado = await service.login({
      email: "Pessoa@exemplo.com",
      senha,
    });

    expect(signAsync).toHaveBeenCalledWith(
      expect.objectContaining({
        sub: "1",
        tipoConta: "financeiro",
        papel: PapelConta.FINANCEIRO,
      }),
    );
    expect(resultado).toMatchObject({
      access_token: "token",
      financeiro: { papel: PapelConta.FINANCEIRO },
    });
  });
});
