import {
  ConflictException,
  Injectable,
  NotFoundException,
  Inject,
} from "@nestjs/common";
import { CACHE_MANAGER, Cache } from "@nestjs/cache-manager";
import { Prisma } from "../generated/prisma/client";
import { PrismaService } from "../prisma/prisma.service";
import type { UsuarioAutenticado } from "../usuario/usuario.service";
import { CriarProdutoDto } from "./dto/criar-produto.dto";
import { CriarTipoProdutoDto } from "./dto/criar-tipo-produto.dto";
import { CriarVendaDto } from "./dto/criar-venda.dto";

const TIPOS_PRODUTO_CACHE_KEY = "vendas:tipos-produto";
const TIPOS_PRODUTO_CACHE_TTL_MS = 60_000;

@Injectable()
export class VendasService {
  constructor(
    private readonly prisma: PrismaService,
    @Inject(CACHE_MANAGER) private readonly cache: Cache,
  ) {}

  async listarTipos() {
    const cache = await this.cache.get<
      Awaited<ReturnType<PrismaService["tipo_produto"]["findMany"]>>
    >(TIPOS_PRODUTO_CACHE_KEY);
    if (cache !== undefined) {
      return cache;
    }

    const tipos = await this.prisma.tipo_produto.findMany({
      orderBy: { nome: "asc" },
    });
    await this.cache.set(
      TIPOS_PRODUTO_CACHE_KEY,
      tipos,
      TIPOS_PRODUTO_CACHE_TTL_MS,
    );
    return tipos;
  }

  async criarTipo(dados: CriarTipoProdutoDto) {
    try {
      const tipo = await this.prisma.tipo_produto.create({
        data: { nome: dados.nome.trim() },
      });
      await this.cache.del(TIPOS_PRODUTO_CACHE_KEY);
      return tipo;
    } catch (erro) {
      if (
        erro instanceof Prisma.PrismaClientKnownRequestError &&
        erro.code === "P2002"
      ) {
        throw new ConflictException("Esse tipo de produto já existe.");
      }

      throw erro;
    }
  }

  async criarProduto(dados: CriarProdutoDto) {
    const cliente = await this.prisma.cliente.findUnique({
      where: { id: dados.clienteId },
    });
    if (!cliente) {
      throw new NotFoundException("Cliente não encontrado.");
    }

    const tipo = await this.prisma.tipo_produto.findUnique({
      where: { id: dados.tipoId },
    });
    if (!tipo) {
      throw new NotFoundException("Tipo de produto não encontrado.");
    }

    return this.prisma.produto_servico.create({
      data: {
        cliente_id: dados.clienteId,
        tipo_id: dados.tipoId,
        nome: dados.nome.trim(),
        ...(dados.descricao !== undefined && {
          descricao: dados.descricao.trim(),
        }),
        preco: dados.preco,
      },
      include: { tipo_produto: true },
    });
  }

  listarProdutos() {
    return this.prisma.produto_servico.findMany({
      where: { ativo: true },
      include: { tipo_produto: true, cliente: true },
      orderBy: { nome: "asc" },
    });
  }

  listarVendas() {
    return this.prisma.venda.findMany({
      include: {
        cliente: true,
        venda_item: {
          include: { produto_servico: true, bloco: true, chapa: true },
        },
      },
      orderBy: { datavenda: "desc" },
    });
  }

  async criarVenda(dados: CriarVendaDto, usuario: UsuarioAutenticado) {
    const cliente = await this.prisma.cliente.findUnique({
      where: { id: dados.clienteId },
    });
    if (!cliente) {
      throw new NotFoundException("Cliente não encontrado.");
    }

    const idsBlocos = dados.itens
      .filter((item) => item.tipo === "BLOCO")
      .map((item) => item.itemId);
    const idsChapas = dados.itens
      .filter((item) => item.tipo === "CHAPA")
      .map((item) => item.itemId);

    const [blocos, chapas] = await Promise.all([
      idsBlocos.length
        ? this.prisma.bloco.findMany({
            where: {
              id: { in: idsBlocos },
              cliente_id: dados.clienteId,
              status: "DISPONIVEL",
            },
          })
        : Promise.resolve([]),
      idsChapas.length
        ? this.prisma.chapa.findMany({
            where: {
              id: { in: idsChapas },
              cliente_id: dados.clienteId,
              status: "DISPONIVEL",
            },
          })
        : Promise.resolve([]),
    ]);

    if (
      blocos.length !== idsBlocos.length ||
      chapas.length !== idsChapas.length
    ) {
      throw new NotFoundException(
        "Um ou mais blocos/chapas não pertencem ao cliente ou não estão disponíveis.",
      );
    }

    const itens = dados.itens.map((item) =>
      item.tipo === "BLOCO"
        ? {
            bloco: { connect: { id: item.itemId } },
            quantidade: new Prisma.Decimal(1),
            preco_unitario: new Prisma.Decimal(item.precoUnitario),
          }
        : {
            chapa: { connect: { id: item.itemId } },
            quantidade: new Prisma.Decimal(1),
            preco_unitario: new Prisma.Decimal(item.precoUnitario),
          },
    );

    const total = itens.reduce(
      (soma, item) =>
        soma.add(item.preco_unitario.mul(item.quantidade).toDecimalPlaces(2)),
      new Prisma.Decimal(0),
    );

    return this.prisma.venda.create({
      data: {
        cliente_id: dados.clienteId,
        ...(usuario.papel === "FINANCEIRO"
          ? { financeiro_id: usuario.id }
          : { usuario_id: usuario.id }),
        total,
        venda_item: { create: itens },
      },
      include: {
        cliente: true,
        venda_item: {
          include: { produto_servico: true, bloco: true, chapa: true },
        },
      },
    });
  }

  async atualizarStatus(id: number, status: string) {
    const venda = await this.prisma.venda.findUnique({
      where: { id },
      include: {
        venda_item: {
          include: { bloco: true, chapa: true },
        },
      },
    });
    if (!venda) {
      throw new NotFoundException("Pedido não encontrado.");
    }

    const vendaAtualizada = await this.prisma.venda.update({
      where: { id },
      data: { status },
    });

    if (status === "PAGA") {
      const idsBlocos = venda.venda_item
        .map((item) => item.bloco_id)
        .filter((itemId): itemId is string => Boolean(itemId));
      const idsChapas = venda.venda_item
        .map((item) => item.chapa_id)
        .filter((itemId): itemId is string => Boolean(itemId));

      await Promise.all([
        idsBlocos.length
          ? this.prisma.bloco.updateMany({
              where: { id: { in: idsBlocos }, status: "DISPONIVEL" },
              data: { status: "VENDIDO" },
            })
          : Promise.resolve(),
        idsChapas.length
          ? this.prisma.chapa.updateMany({
              where: { id: { in: idsChapas }, status: "DISPONIVEL" },
              data: { status: "VENDIDO" },
            })
          : Promise.resolve(),
      ]);
    }

    return vendaAtualizada;
  }

  async marcarBlocoVendido(id: string) {
    const resultado = await this.prisma.bloco.updateMany({
      where: { id, status: "DISPONIVEL" },
      data: { status: "VENDIDO" },
    });

    if (resultado.count === 0) {
      const bloco = await this.prisma.bloco.findUnique({
        where: { id },
        select: { status: true },
      });
      if (!bloco) {
        throw new NotFoundException("Bloco não encontrado.");
      }

      throw new ConflictException("O bloco não está disponível para venda.");
    }

    const bloco = await this.prisma.bloco.findUnique({ where: { id } });
    if (!bloco) {
      throw new NotFoundException("Bloco não encontrado.");
    }

    return bloco;
  }

  async marcarChapaVendida(id: string) {
    const resultado = await this.prisma.chapa.updateMany({
      where: { id, status: "DISPONIVEL" },
      data: { status: "VENDIDO" },
    });

    if (resultado.count === 0) {
      const chapa = await this.prisma.chapa.findUnique({
        where: { id },
        select: { status: true },
      });
      if (!chapa) {
        throw new NotFoundException("Chapa não encontrada.");
      }

      throw new ConflictException("A chapa não está disponível para venda.");
    }

    const chapa = await this.prisma.chapa.findUnique({ where: { id } });
    if (!chapa) {
      throw new NotFoundException("Chapa não encontrada.");
    }

    return chapa;
  }
}
