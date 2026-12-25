# Mapa do modelo SQL

Este documento explica o banco de dados em linguagem simples. A ideia é ajudar a entender "quem se liga com quem" antes de mexer em API, telas ou relatórios.

## Visão rápida por área

| Área | Tabelas | Para que serve |
|------|---------|----------------|
| Acesso e perfis | `usuario`, `fornecedor` | Login, permissões e cadastro de fornecedores. |
| Catálogo | `categoria`, `produto` | Lista oficial de produtos (sugestões provisórias ficam em `item_solicitacao`). |
| Janela de solicitação | `periodo_solicitacao` | Define quando docentes podem preencher solicitações. |
| Solicitações | `solicitacao`, `item_solicitacao` | Pedido do docente e seus itens. |
| Cotação com fornecedor | `solicitacao_fornecedor`, `item_fornecedor` | Envio da solicitação para fornecedores e respostas de preço/entrega. |
| Compras e estoque | `pedido_compra`, `item_pedido`, `estoque`, `movimentacao_estoque`, `aquisicao_direta` | Compras, entrada, saldo por lote e movimentações. |
| Auditoria | `auditoria` | Histórico técnico de operações relevantes. |

## Diagrama ER

```mermaid
erDiagram
    USUARIO {
        string id PK
        string nome
        string email UK
        string perfil
        boolean ativo
        datetime criado_em
    }

    FORNECEDOR {
        string id PK
        string usuario_id FK
        string razao_social
        string cnpj UK
        string contato
    }

    CATEGORIA {
        string id PK
        string nome UK
        string descricao
    }

    PRODUTO {
        string id PK
        string categoria_id FK
        string nome
        string apresentacao
        string unidade_medida
        boolean ativo
    }

    PERIODO_SOLICITACAO {
        string id PK
        string nome
        string tipo
        boolean ativo
        string hora_inicio
        string hora_fim
        smallint dia_semana_inicio
        smallint dia_semana_fim
        smallint dia_inicio
        smallint dia_fim
        date data_inicio
        date data_fim
        string criado_por FK
        datetime criado_em
    }

    SOLICITACAO {
        string id PK
        string docente_id FK
        string periodo_id FK
        smallint mes
        smallint ano
        string status
        datetime criado_em
    }

    ITEM_SOLICITACAO {
        string id PK
        string solicitacao_id FK
        string produto_id FK
        string variacao
        string produto_nome
        boolean sugerido
        string sugestao_status
        decimal quantidade_solicitada
        decimal quantidade_estoque
        decimal quantidade_comprar
        string observacao
    }

    SOLICITACAO_FORNECEDOR {
        string id PK
        string solicitacao_id FK
        string fornecedor_id FK
        string status
        datetime criado_em
        datetime respondido_em
    }

    ITEM_FORNECEDOR {
        string id PK
        string solicitacao_fornecedor_id FK
        string item_solicitacao_id FK
        boolean pode_entregar
        decimal preco_unitario
        string observacao
    }

    SUGESTAO_PRODUTO {
        string id PK
        string docente_id FK
        string nome
        string unidade_medida
        string categoria_id FK
        string observacao
        string status
        datetime criado_em
    }

    PEDIDO_COMPRA {
        string id PK
        string criado_por FK
        smallint mes
        smallint ano
        string status
        datetime criado_em
    }

    ITEM_PEDIDO {
        string id PK
        string pedido_id FK
        string produto_id FK
        decimal quantidade_necessaria
        decimal quantidade_estoque
        decimal quantidade_total
    }

    ESTOQUE {
        string id PK
        string produto_id FK
        string fornecedor_id FK
        string recebido_por FK
        decimal quantidade_recebida
        decimal quantidade_atual
        date data_entrada
        date data_validade
        string lote
        string status
        string observacao
    }

    MOVIMENTACAO_ESTOQUE {
        string id PK
        string estoque_id FK
        string usuario_id FK
        string tipo
        decimal quantidade
        string motivo
        datetime criado_em
    }

    AQUISICAO_DIRETA {
        string id PK
        string responsavel_id FK
        string produto_id FK
        decimal quantidade
        decimal valor_total
        string estabelecimento
        string comprovante_url
        date data_aquisicao
        date data_validade
        string observacao
    }

    AUDITORIA {
        string id PK
        string usuario_id FK
        string tabela
        string registro_id
        string operacao
        json dados_anteriores
        json dados_novos
        datetime criado_em
    }

    USUARIO ||--o| FORNECEDOR : "pode_ser"
    USUARIO ||--o{ PERIODO_SOLICITACAO : "cria"
    USUARIO ||--o{ SOLICITACAO : "docente_faz"
    USUARIO ||--o{ SUGESTAO_PRODUTO : "sugere"
    USUARIO ||--o{ PEDIDO_COMPRA : "cria"
    USUARIO ||--o{ ESTOQUE : "recebe"
    USUARIO ||--o{ MOVIMENTACAO_ESTOQUE : "registra"
    USUARIO ||--o{ AQUISICAO_DIRETA : "compra"
    USUARIO ||--o{ AUDITORIA : "executa"

    CATEGORIA ||--o{ PRODUTO : "agrupa"
    CATEGORIA ||--o{ SUGESTAO_PRODUTO : "classifica"

    PERIODO_SOLICITACAO ||--o{ SOLICITACAO : "abre_janela"
    SOLICITACAO ||--o{ ITEM_SOLICITACAO : "tem"
    PRODUTO ||--o{ ITEM_SOLICITACAO : "pode_ser_item"

    SOLICITACAO ||--o{ SOLICITACAO_FORNECEDOR : "envia_para"
    FORNECEDOR ||--o{ SOLICITACAO_FORNECEDOR : "recebe"
    SOLICITACAO_FORNECEDOR ||--o{ ITEM_FORNECEDOR : "tem_respostas"
    ITEM_SOLICITACAO ||--o{ ITEM_FORNECEDOR : "recebe_cotacao"

    PEDIDO_COMPRA ||--o{ ITEM_PEDIDO : "tem"
    PRODUTO ||--o{ ITEM_PEDIDO : "entra_no_pedido"

    PRODUTO ||--o{ ESTOQUE : "tem_lotes"
    FORNECEDOR ||--o{ ESTOQUE : "fornece"
    ESTOQUE ||--o{ MOVIMENTACAO_ESTOQUE : "movimenta"

    PRODUTO ||--o{ AQUISICAO_DIRETA : "comprado_direto"
```

## Como ler as ligações

- `usuario` é o centro de autenticação. Um usuário pode ser docente, admin, direção, cozinha, fornecedor etc.
- `fornecedor` é uma extensão de `usuario`: todo fornecedor também faz login.
- `categoria` organiza `produto`.
- `solicitacao` é o cabeçalho do pedido do docente; `item_solicitacao` são os itens.
- `periodo_solicitacao` controla quando uma solicitação pode ser preenchida.
- `solicitacao_fornecedor` representa o envio de uma solicitação para um fornecedor específico.
- `item_fornecedor` guarda a resposta do fornecedor para cada item: pode entregar, preço e observação.
- `estoque` representa lotes/saldos; `movimentacao_estoque` registra entradas, saídas, perdas e ajustes.
- `aquisicao_direta` registra compras diretas e também gera entrada de estoque pela API.

## Fluxo principal do sistema

1. Admin/direção cadastra categorias, produtos, fornecedores e períodos.
2. Docente cria uma `solicitacao` dentro de um `periodo_solicitacao`.
3. Cada produto solicitado vira um `item_solicitacao`.
4. Coordenação/direção envia a solicitação para um ou mais fornecedores.
5. Cada envio cria uma `solicitacao_fornecedor`.
6. Cada item enviado cria uma `item_fornecedor`, onde o fornecedor responde preço e disponibilidade.
7. Ao receber/comprar produtos, o sistema atualiza `estoque`.
8. Toda saída, perda ou ajuste de lote fica em `movimentacao_estoque`.

## Regras importantes do banco

| Regra | Onde fica | Por que existe |
|-------|-----------|----------------|
| Um e-mail por usuário | `usuario.email` único | Evita login duplicado. |
| Uma categoria por nome | `categoria.nome` único | Evita catálogo duplicado. |
| Um CNPJ por fornecedor | `fornecedor.cnpj` único | Evita fornecedores repetidos. |
| Uma solicitação enviada uma vez para cada fornecedor | `solicitacao_fornecedor(solicitacao_id, fornecedor_id)` único | Evita reenvio duplicado. |
| Uma resposta por item em cada envio | `item_fornecedor(solicitacao_fornecedor_id, item_solicitacao_id)` único | Evita resposta duplicada. |
| Deletar solicitação apaga seus itens/envios/respostas | `ON DELETE CASCADE` | Evita registros órfãos. |
| Deletar período/produto/categoria opcional preserva histórico com `NULL` | `ON DELETE SET NULL` em referências opcionais | Evita perder solicitações antigas. |

## Índices de performance

| Índice | Ajuda em |
|--------|----------|
| `ix_solicitacao_ano_mes` | filtros por mês/ano no dashboard e listagens. |
| `ix_solicitacao_status` | filtros por status de solicitação. |
| `ix_produto_nome` | busca/listagem de produtos. |
| `ix_produto_ativo` | catálogo ativo. |
| `ix_estoque_status_validade` | vencimentos e estoque disponível. |
| `ix_solicitacao_fornecedor_fornecedor_id` | portal do fornecedor. |
| `ix_item_solicitacao_solicitacao_id` | carregar itens de uma solicitação. |
| `ix_movimentacao_estoque_estoque_id` | histórico de movimentações por lote. |
| `ix_sugestao_produto_status` | fila de sugestões pendentes/aprovadas/rejeitadas. |

## Tabelas por prioridade de negócio

1. `usuario`, `fornecedor`: acesso e permissões.
2. `categoria`, `produto`: catálogo.
3. `periodo_solicitacao`, `solicitacao`, `item_solicitacao`: pedido do docente.
4. `solicitacao_fornecedor`, `item_fornecedor`: cotação/resposta do fornecedor.
5. `estoque`, `movimentacao_estoque`, `aquisicao_direta`: controle físico de produtos.
6. `pedido_compra`, `item_pedido`: base para compras planejadas.
7. `auditoria`: histórico técnico.
