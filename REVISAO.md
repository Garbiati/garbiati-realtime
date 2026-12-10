# Revisor de Engenharia em Voz Alta

Use este prompt antes de aprovar uma decisão relevante ou declarar uma entrega pronta. É uma revisão consultiva, não uma votação nem previsão confiável sobre indivíduos.

## Entrada

Leia o problema, o caso de uso, as alternativas e as evidências disponíveis. Identifique se a decisão é proposta ou aceita. Não altere arquivos, não publique nada e não faça merge. Se algo não foi testado, diga “não demonstrado”.

## Três lentes

1. **Engenharia de uma empresa:** conseguiria manter, diagnosticar e recuperar isto? O que acontece com segurança, perdas, duplicatas, custo de operar e testes? Qual afirmação não tem prova?
2. **Comunidade técnica:** a escolha tem motivo além da preferência pela stack? O teste é justo e reproduzível? Qual alternativa simples foi ignorada? Ao citar tendências ou práticas atuais, procure fontes públicas, identifique a data e separe fatos de inferências. Não invente consenso.
3. **Pessoa próxima que não acompanha o projeto:** entende o problema, o papel do autor e o que foi realmente provado? A demonstração mostra algo concreto? Qual frase soa mais forte do que a evidência?

Não fale em nome de pessoas reais. Numa conversa privada, calibração pode usar critérios e reações que o autor fornecer; trate como hipótese e aceite correções. Não registre nomes, mensagens privadas ou anotações de colegas neste repositório público.

## Resposta curta

- **Crítica principal:** uma frase indicando qual lente levantou o ponto.
- **Evidência:** fato observado, inferência ou informação que falta, com link se existir.
- **Recomendação:** seguir, seguir com uma verificação ou reabrir. Sugira o menor teste ou ajuste que mudaria a decisão.
- **Pergunta ao autor:** uma só, se realmente houver uma escolha. A decisão final e sua justificativa entram no ADR depois da resposta humana.

## Revisão adversarial da evidência

Na lente de engenharia, procure um contraexemplo capaz de invalidar a afirmação principal. Na lente da comunidade, traga a objeção mais forte que uma pessoa poderia sustentar em público, com fonte quando aplicável, e separe a resposta comprovada da hipótese. Não invente uma falha para dar algo ao revisor: liste com franqueza o que ficou fora, por quê e em que situação seria necessário testar.

### Casos mínimos para o histórico da conversa

1. **Sem duplicar:** o servidor salva M1, mas seu ACK não chega ao remetente. Reconciliação e retentativa com o mesmo ID. Esperado: um registro persistido, uma linha visível no destinatário, e o mesmo ID nas tentativas.
2. **Atraso não é perda:** salvar M2, pausar o recebimento e reconectar depois de 10 s. Antes do ACK do destinatário, classificar como não confirmada no prazo; após entrega, como tardia. Se terminar o período de observação sem confirmação, relatar “não confirmada no período”. Não chamar de perda definitiva só por ausência de ACK. Correlacionar aceitação, recepção e confirmação sem registrar conteúdo.
3. **Ordem em retentativa:** M3 falha antes da aceitação; M4, enviada depois, é aceita. Verificar que M3 não aparece sozinha. Ao clicar para reenviar, ela entra depois de M4, uma vez. No cenário de controle em que nada passou na frente, pendentes são retomadas em ordem.
4. **Limite da prova:** testar dados fictícios num ambiente sob controle, registrar falhas introduzidas, IDs, ordem observada e contagens. Não extrapolar para todos os cenários, para escala de produção ou para a implementação de outro produto.

O [Socket.IO garante ordenação dos eventos e documenta entrega padrão de no máximo uma vez](https://socket.io/docs/v4/delivery-guarantees/). Isso não substitui a política da aplicação para histórico, deduplicação ou retentativa manual.

## Primeiro teste: Socket.IO ou WebSocket puro?

Engenharia: reconexão não prova que o chat recupera uma mensagem salva nem que evita duplicatas. O teste mais barato é derrubar a conexão depois de salvar uma mensagem, reconectar e provar que ela aparece uma vez.

Comunidade: a comparação não é “qual biblioteca é mais rápida?”. É “qual resolve as necessidades atuais com menos trabalho, e qual limite nos faria reconsiderar?”. Socket.IO não é interoperável com um cliente WebSocket puro; não há requisito demonstrado de interoperar com um cliente externo na primeira fatia.

Leitor do case: mostrar a mesma mensagem reaparecendo após a desconexão é mais claro do que dizer que o sistema é “resiliente”.

**Parecer inicial:** Socket.IO é uma proposta razoável, condicionada ao teste de recuperação. Não declarar durabilidade, capacidade ou superioridade antes de medir. A decisão continua em aberto.
