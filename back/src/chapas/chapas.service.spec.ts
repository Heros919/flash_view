import type { PrismaService } from "../prisma/prisma.service";
import { ChapasService } from "./chapas.service";

jest.mock("../generated/prisma/client", () => ({
  Prisma: {},
}));

jest.mock("../prisma/prisma.service", () => ({
  PrismaService: class PrismaService {},
}));

describe("ChapasService", () => {
  const prisma = {
    venda_item: {
      count: jest.fn(),
    },
    chapa: {
      delete: jest.fn(),
    },
  };
  let service: ChapasService;

  beforeEach(() => {
    jest.clearAllMocks();
    service = new ChapasService(prisma as unknown as PrismaService);
  });

  it("preserves a slab referenced by a sale and explains why it cannot be deleted", async () => {
    prisma.venda_item.count.mockResolvedValue(1);

    await expect(service.excluirChapa("chapa-1")).rejects.toThrow(
      "faz parte do histórico de vendas",
    );
    expect(prisma.venda_item.count).toHaveBeenCalledWith({
      where: { chapa_id: "chapa-1" },
    });
    expect(prisma.chapa.delete).not.toHaveBeenCalled();
  });

  it("deletes a slab that has no sale references", async () => {
    prisma.venda_item.count.mockResolvedValue(0);
    prisma.chapa.delete.mockResolvedValue({});

    await expect(service.excluirChapa("chapa-1")).resolves.toEqual({
      id: "chapa-1",
      mensagem: "Chapa excluída com sucesso",
    });
    expect(prisma.chapa.delete).toHaveBeenCalledWith({
      where: { id: "chapa-1" },
    });
  });
});
