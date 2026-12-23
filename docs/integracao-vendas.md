# Integração do sistema de vendas com o site da CS

Quando o sistema de vendas registra uma venda, uma reserva ou uma
liberação, ele avisa o site. A situação da unidade muda na hora, na
página do empreendimento e na área do corretor.

## Endereço

```
https://csempreendimentos.csstm.com.br/api/integracao/unidades
```

Toda chamada leva a chave no cabeçalho:

```
Authorization: Bearer <chave>
```

A CS passa a chave por um canal privado, nunca por e-mail aberto ou grupo.
Ela fica guardada na Vercel, na variável `INTEGRACAO_VENDAS_TOKEN` (com 32
caracteres ou mais). Sem essa variável, o endereço responde 503.

## 1. Ver os nomes que o site usa (GET)

```
GET /api/integracao/unidades
```

Resposta:

```json
{
  "empreendimentos": [
    {
      "empreendimento": "house-premium-residence",
      "nome": "House Premium Residence",
      "unidades": [
        { "id": "8c1e…", "unidade": "Casa 06", "situacao": "disponivel", "valor": 320000 }
      ]
    }
  ]
}
```

Use o `empreendimento` (o endereço da página) e o nome ou o `id` da
unidade para ligar as unidades do sistema às do site.

## 2. Mudar a situação (POST)

```
POST /api/integracao/unidades
Content-Type: application/json
```

Uma unidade:

```json
{ "empreendimento": "house-premium-residence", "unidade": "Casa 06", "situacao": "vendida" }
```

Várias de uma vez (até 200):

```json
{
  "unidades": [
    { "empreendimento": "house-premium-residence", "unidade": "Casa 06", "situacao": "vendida" },
    { "empreendimento": "aurora-premium-residence", "unidade": "Casa 02", "situacao": "reservada" }
  ]
}
```

- `situacao`: `disponivel`, `reservada` ou `vendida`.
- `unidade`: o nome como está no site ("Casa 06", sem diferença de
  maiúscula ou acento) ou o `id` da unidade.
- `valor` (opcional): número em reais, como `320000`. Só muda o preço se vier.

Quando a reserva de 24 horas vence no sistema, mande a mesma unidade com
`"situacao": "disponivel"`.

Resposta:

```json
{ "atualizadas": 1, "falhas": 0, "resultado": [ { "empreendimento": "house-premium-residence", "unidade": "Casa 06", "ok": true } ] }
```

| Código | Quer dizer |
| --- | --- |
| 200 | Pelo menos uma unidade foi atualizada (veja `resultado` para as falhas). |
| 400 | O corpo não está no formato acima. |
| 401 | Chave errada ou ausente. |
| 404 | Nenhuma unidade encontrada. |
| 503 | A integração ainda não foi ligada na Vercel. |

## Exemplo com curl

```bash
curl -X POST https://csempreendimentos.csstm.com.br/api/integracao/unidades \
  -H "Authorization: Bearer $CHAVE" \
  -H "Content-Type: application/json" \
  -d '{"empreendimento":"house-premium-residence","unidade":"Casa 06","situacao":"vendida"}'
```

O endereço só muda a situação e o valor. Ele não cria nem apaga unidade e
não lê nenhum dado de cliente ou corretor.
