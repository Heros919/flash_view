# Flash View API

Backend REST do Flash View, desenvolvido com NestJS e TypeScript. A API atende
ao cadastro e à consulta de blocos, chapas, clientes, catálogo e pedidos.

## Tecnologias

- NestJS 11 e TypeScript
- PostgreSQL com Prisma ORM (o projeto não usa TypeORM)
- JWT e Passport para autenticação
- Swagger UI e OpenAPI para explorar e integrar a API
- `class-validator` e `class-transformer` para validação de entrada
- Docker Compose para executar a API e o PostgreSQL
- Cache em memória do NestJS para a lista de tipos de produto

## Requisitos

- Node.js 20 ou superior e npm
- PostgreSQL 17, local ou via Docker
- Docker Desktop com Docker Compose, se for usar containers

## Configuração local

1. Instale as dependências:

   ```bash
   npm install
   ```

2. Crie `.env.local` com a conexão do seu PostgreSQL. Esse arquivo tem
   prioridade sobre `.env`:

   ```env
   DATABASE_URL="postgresql://postgres:senha@localhost:5432/flash_view?schema=public"
   JWT_SECRET="substitua-por-uma-chave-aleatoria-longa"
   ```

3. Gere o cliente Prisma, aplique as migrations e inicie a API:

   ```bash
   npx prisma generate
   npm run db:migrate
   npm run start:dev
   ```

A API fica disponível em `http://localhost:3000`.

## Executar com Docker Compose

Prepare `.env` usando `.env.example` como referência. Se `.env` já existir,
preserve as configurações locais e confirme que ele define `DB_NAME`, `DB_USER`,
`DB_PASSWORD`, `DATABASE_URL` (com host `db` e porta `5432`) e `JWT_SECRET`.
Mantenha usuário, senha e nome do banco de `DATABASE_URL` alinhados com as
variáveis `DB_USER`, `DB_PASSWORD` e `DB_NAME`. Use valores próprios para a
senha do banco e o segredo JWT. Depois, execute na pasta `back`:

```bash
docker compose up --build
```

O Compose aguarda o PostgreSQL ficar saudável, aplica as migrations e inicia a
API. O banco fica disponível na porta `5433` do host; de dentro da rede Docker,
a API usa o serviço `db` na porta `5432`.

Para parar os serviços sem apagar os dados persistidos:

```bash
docker compose down
```

## Autenticação e permissões

Envie o JWT no cabeçalho das rotas protegidas:

```text
Authorization: Bearer <token>
```

- **Funcionário:** cadastra e consulta blocos e chapas de acordo com as regras
  do sistema.
- **Financeiro:** gerencia clientes, catálogo e pedidos.
- **Administrador:** gerencia contas e tem acesso administrativo.

O cadastro público cria contas de Funcionário. O primeiro Administrador deve
ser configurado uma única vez pela interface de bootstrap. Senhas são
armazenadas com hash bcrypt.

## Endpoints principais

| Método                           | Rota                          | Acesso / finalidade                     |
| -------------------------------- | ----------------------------- | --------------------------------------- |
| `POST`                           | `/auth/registrar`             | Cadastro de Funcionário                 |
| `POST`                           | `/auth/login`                 | Autenticação                            |
| `POST`                           | `/auth/bootstrap-admin`       | Configuração inicial do Administrador   |
| `GET`, `POST`, `PATCH`, `DELETE` | `/blocos` e `/blocos/:id`     | Gestão de blocos                        |
| `GET`, `POST`, `PATCH`, `DELETE` | `/chapas` e `/chapas/:id`     | Gestão de chapas                        |
| `GET`, `POST`                    | `/cliente`                    | Consulta e cadastro de clientes         |
| `GET`, `POST`                    | `/tipos-produto`              | Consulta e cadastro de tipos de produto |
| `GET`, `POST`                    | `/produtos`                   | Consulta e cadastro de produtos         |
| `GET`, `POST`                    | `/vendas`                     | Consulta e criação de pedidos           |
| `PATCH`                          | `/vendas/:id/status`          | Atualização do status do pedido         |
| `GET`, `POST`, `PATCH`, `DELETE` | `/usuarios` e `/usuarios/:id` | Gestão de contas                        |

As permissões são verificadas pelos guards JWT e de papéis. Os DTOs são
validados globalmente: campos desconhecidos são rejeitados e os valores podem
ser convertidos para os tipos declarados. Erros de validação e regras de
negócio são retornados como respostas HTTP apropriadas.

## Swagger e OpenAPI

Em desenvolvimento, a documentação interativa fica em
`http://localhost:3000/api/docs`; o documento OpenAPI em JSON fica em
`http://localhost:3000/api/docs-json`. Use o botão **Authorize** na interface
para informar um JWT nas rotas protegidas. Rotas públicas não exigem token.

O plugin do NestJS gera esquemas dos DTOs a partir dos validadores existentes,
e os controllers agrupam os endpoints por área. Os uploads de imagem estão
descritos como `multipart/form-data`.

Por segurança, a documentação fica desativada quando `NODE_ENV=production`.
Para habilitá-la explicitamente nesse ambiente, defina `SWAGGER_ENABLED=true`;
evite fazer isso em uma implantação pública sem controlar o acesso.

## Cache

`GET /tipos-produto` usa cache em memória com TTL de 60 segundos. A lista é
compartilhada entre os usuários autorizados, pois contém apenas o catálogo de
tipos; a criação por `POST /tipos-produto` invalida a entrada imediatamente.
O cache não armazena respostas de autenticação ou dados pessoais.

Esse armazenamento é local ao processo da API. Em uma implantação com várias
réplicas, cada réplica terá seu próprio cache; nesse cenário, use um backend
compartilhado, como Redis.

## Banco de dados e migrations

O esquema Prisma está em `src/prisma/schema.prisma`; as migrations estão em
`src/prisma/migrations/`.

```bash
# Aplicar migrations existentes
npm run db:migrate

# Criar uma migration durante o desenvolvimento
npx prisma migrate dev --name nome_da_mudanca
```

O acesso ao banco é feito por `PrismaService`. Transações são usadas nos fluxos
que precisam de consistência entre várias operações.

## Testes e build

```bash
npm test -- --runInBand
npm run test:e2e
npm run build
```
