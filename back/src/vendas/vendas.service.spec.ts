import { Test, TestingModule } from "@nestjs/testing";
import { CACHE_MANAGER } from "@nestjs/cache-manager";
import { PrismaService } from "../prisma/prisma.service";
import { PapelConta } from "../generated/prisma/enums";
import { VendasService } from "./vendas.service";

jest.mock("../generated/prisma/client", () => ({
  Prisma: {
    Decimal: require("@prisma/client/runtime/library").Decimal,
    PrismaClientKnownRequestError: class PrismaClientKnownRequestError extends Error {},
  },
}));

jest.mock("../prisma/prisma.service", () => ({
  PrismaService: class PrismaService {},
}));

const { Decimal } = require("@prisma/client/runtime/library");

describe("VendasService", () => {
  let service: VendasService;
  const prisma = {
    bloco: {
      updateMany: jest.fn(),
      findUnique: jest.fn(),
      findMany: jest.fn(),
    },
    chapa: {
      updateMany: jest.fn(),
      findUnique: jest.fn(),
      findMany: jest.fn(),
    },
    cliente: {
      findUnique: jest.fn(),
    },
    tipo_produto: {
      findMany: jest.fn(),
      create: jest.fn(),
    },
    produto_servico: {
      findMany: jest.fn(),
    },
    venda: {
      create: jest.fn(),
      findUnique: jest.fn(),
      update: jest.fn(),
    },
  };
  const cache = {
    get: jest.fn(),
    set: jest.fn(),
    del: jest.fn(),
  };

  beforeEach(async () => {
    jest.clearAllMocks();
    cache.get.mockResolvedValue(undefined);
    const module: TestingModule = await Test.createTestingModule({
      providers: [
        VendasService,
        { provide: PrismaService, useValue: prisma },
        { provide: CACHE_MANAGER, useValue: cache },
      ],
    }).compile();

    service = module.get<VendasService>(VendasService);
  });

  it("caches product types and reuses the cached result", async () => {
    const tipos = [{ id: 1, nome: "Granito" }];
    prisma.tipo_produto.findMany.mockResolvedValue(tipos);

    await expect(service.listarTipos()).resolves.toEqual(tipos);
    expect(cache.set).toHaveBeenCalledWith(
      "vendas:tipos-produto",
      tipos,
      60_000,
    );

    cache.get.mockResolvedValue(tipos);
    await expect(service.listarTipos()).resolves.toEqual(tipos);
    expect(prisma.tipo_produto.findMany).toHaveBeenCalledTimes(1);
  });

  it("invalidates cached product types after creating a new type", async () => {
    const tipo = { id: 2, nome: "Mármore" };
    prisma.tipo_produto.create.mockResolvedValue(tipo);

    await expect(service.criarTipo({ nome: " Mármore " })).resolves.toEqual(
      tipo,
    );

    expect(prisma.tipo_produto.create).toHaveBeenCalledWith({
      data: { nome: "Mármore" },
    });
    expect(cache.del).toHaveBeenCalledWith("vendas:tipos-produto");
  });

  it("creates an order attributed to the authenticated finance account", async () => {
    prisma.cliente.findUnique.mockResolvedValue({ id: 8 });
    prisma.bloco.findMany.mockResolvedValue([
      {
        id: "bloco-12",
        cliente_id: 8,
        status: "DISPONIVEL",
      },
    ]);
    prisma.venda.create.mockImplementation(({ data }) => Promise.resolve(data));

    const result = await service.criarVenda(
      {
        clienteId: 8,
        itens: [{ tipo: "BLOCO", itemId: "bloco-12", precoUnitario: 19.99 }],
      },
      {
        id: 4,
        cpf: "12345678901",
        nome: "Financeiro",
        email: "financeiro@exemplo.com",
        ativo: true,
        papel: PapelConta.FINANCEIRO,
      },
    );

    const createArgs = prisma.venda.create.mock.calls[0][0];
    expect(createArgs.data).toMatchObject({
      cliente_id: 8,
      financeiro_id: 4,
    });
    expect(createArgs.data.usuario_id).toBeUndefined();
    expect(createArgs.data.funcionario_id).toBeUndefined();
    expect(createArgs.data.venda_item.create[0].bloco.connect).toEqual({
      id: "bloco-12",
    });
    expect(createArgs.data.venda_item.create[0].quantidade.toString()).toBe(
      "1",
    );
    expect(createArgs.data.venda_item.create[0].preco_unitario.toString()).toBe(
      "19.99",
    );
    expect(createArgs.data.total.toString()).toBe("19.99");
    expect(result.financeiro_id).toBe(4);
  });

  it("concludes an open order using the PAGA status accepted by the database", async () => {
    prisma.venda.findUnique.mockResolvedValue({
      id: 21,
      status: "ABERTA",
      venda_item: [],
    });
    prisma.venda.update.mockResolvedValue({
      id: 21,
      status: "PAGA",
    });

    await expect(service.atualizarStatus(21, "PAGA")).resolves.toEqual({
      id: 21,
      status: "PAGA",
    });
    expect(prisma.venda.update).toHaveBeenCalledWith({
      where: { id: 21 },
      data: { status: "PAGA" },
    });
  });

  it("marks an available block as sold", async () => {
    prisma.bloco.updateMany.mockResolvedValue({ count: 1 });
    prisma.bloco.findUnique.mockResolvedValue({
      id: "bloco-1",
      status: "VENDIDO",
    });

    await expect(service.marcarBlocoVendido("bloco-1")).resolves.toMatchObject({
      status: "VENDIDO",
    });
    expect(prisma.bloco.updateMany).toHaveBeenCalledWith({
      where: { id: "bloco-1", status: "DISPONIVEL" },
      data: { status: "VENDIDO" },
    });
  });

  it("marks an available slab as sold", async () => {
    prisma.chapa.updateMany.mockResolvedValue({ count: 1 });
    prisma.chapa.findUnique.mockResolvedValue({
      id: "chapa-1",
      status: "VENDIDO",
    });

    await expect(service.marcarChapaVendida("chapa-1")).resolves.toMatchObject({
      status: "VENDIDO",
    });
    expect(prisma.chapa.updateMany).toHaveBeenCalledWith({
      where: { id: "chapa-1", status: "DISPONIVEL" },
      data: { status: "VENDIDO" },
    });
  });

  it("does not mark an unavailable block as sold a second time", async () => {
    prisma.bloco.updateMany.mockResolvedValue({ count: 0 });
    prisma.bloco.findUnique.mockResolvedValue({ status: "VENDIDO" });

    await expect(service.marcarBlocoVendido("bloco-1")).rejects.toThrow(
      "O bloco não está disponível para venda.",
    );
    expect(prisma.bloco.updateMany).toHaveBeenCalledTimes(1);
  });
});
