# Flash View - API

API desenvolvida com NestJS e Prisma para autenticação, cadastro de blocos,
chapas, clientes, produtos e pedidos do sistema Flash View.

## Tecnologias

- NestJS
- TypeScript
- Prisma
- PostgreSQL
- Docker e Docker Compose
- JWT

## Configuração

Instale as dependências:

```bash
npm install
```

Para executar localmente, configure o banco de dados e defina `DATABASE_URL`
no arquivo `.env.local`. Este arquivo tem prioridade sobre uma configuração
remota do banco.

```env
DATABASE_URL="postgresql://usuario:senha@localhost:5432/flash_view"
```

Execute as migrações:

```bash
npm run db:migrate
```

## Executar

```bash
npm run start
```

Modo de desenvolvimento com atualização automática:

```bash
npm run start:dev
```

Modo de produção:

```bash
npm run start:prod
```

## Testes

```bash
npm run test
npm run test:e2e
npm run test:cov
```

## Contas e permissões

O cadastro público cria apenas contas de Funcionário. O primeiro acesso
Administrativo deve ser configurado por `/bootstrap-admin.html`.

- Funcionário: cadastra blocos e chapas vinculados à sua conta.
- Faturamento: gerencia clientes, produtos e pedidos.
- Administrador: gerencia contas e possui acesso à área administrativa.

As informações internas de identificação de funcionários e clientes são usadas
pela API, mas não precisam ser exibidas nas telas operacionais. Os IDs desses
cadastros ficam disponíveis somente na área de gestão administrativa do
Administrador.

## Autenticação

Todos os endpoints protegidos recebem o token JWT no cabeçalho:

```text
Authorization: Bearer SEU_TOKEN
```

Os endpoints principais são:

```text
POST /auth/registrar
POST /auth/login
POST /auth/bootstrap-admin

GET  /blocos
POST /blocos
PATCH /blocos/:id
DELETE /blocos/:id

GET  /chapas
POST /chapas
PATCH /chapas/:id
DELETE /chapas/:id

GET  /cliente
POST /cliente

GET  /tipos-produto
POST /tipos-produto

GET  /produtos
POST /produtos

GET  /vendas
POST /vendas
PATCH /vendas/:id/status

GET  /usuarios
POST /usuarios
PATCH /usuarios/:id
DELETE /usuarios/:id
```

Ao cadastrar blocos ou chapas, a API obtém o funcionário responsável pelo
token autenticado. Essa associação não depende de o usuário informar o ID em
um formulário.
