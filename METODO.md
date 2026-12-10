# Engenharia em Voz Alta | Método

O [plano](PLANO.md) define o que precisa funcionar. Este documento registra como saímos da conversa para o código e para uma prova reproduzível. GitHub é a fonte de verdade; a conversa por voz é o ponto de partida.

## Discovery antes de escolher tecnologia

1. Partir da jornada: quem está usando, o que quer fazer e o que espera ver. Observar o comportamento de produtos atuais ou documentação de uso; não confundir referência de experiência com prova da arquitetura deles.
2. Para cada caso de uso, mapear o caminho normal e as interrupções: falta de rede, demora, rejeição, reconexão, repetição, perda de permissão e recuperação, conforme se apliquem. Descrever o que o usuário vê, o que pode fazer e como o sistema comprova o estado. Exemplo de anexo: progresso, conclusão, falha e retentativa; explorar componente existente só depois de fechar o comportamento esperado.
3. Classificar os casos em essencial para a primeira versão, posterior ou dúvida a resolver. Amarrar cada caso essencial a teste reproduzível e evidência. Uma POC pode provar várias hipóteses, mas não recebe crédito pelo que não testou; regra e evidência podem ser reaproveitadas mesmo se o código mudar.
4. Separar experiência, garantias de entrega e escolha de tecnologia. Sem ACK, distinguir aceitação, persistência, despacho, recepção e confirmação; correlacionar por ID, sem conteúdo de mensagens nos logs. Só atribuir um problema ao runtime após isolar a etapa, controlar o cenário e comparar.

## Um ciclo por fatia

1. **Definir:** problema, exemplo de uso, critério verificável e o que fica fora.
2. **Decidir:** no máximo duas opções relevantes. Registrar a recomendação, o que ela perde, quem aprovou e quando reconsiderar. Status: proposta, aceita ou revista.
3. **Executar:** uma fatia pequena por PR, com referência à decisão. Um agente implementa; revisão independente confere o diff e os critérios. Aprovação é humana.
4. **Demonstrar:** registrar o comando ou roteiro reproduzível, ambiente, resultado real, limitações e próxima decisão. Resumir a intenção ditada; não publicar áudio, prompts brutos ou informações privadas.

Começamos com estes dois arquivos. Separar decisões em `docs/decisoes/` e evidências em `docs/testes/` quando houver conteúdo suficiente, sem criar pastas só por criar.

## ADRs leves: por que fizemos assim?

Antes de aprovar uma decisão relevante ou declarar uma entrega pronta, aplicar o [revisor de Engenharia em Voz Alta](REVISAO.md). Levar ao autor a principal objeção, o que a evidência sustenta e uma recomendação. A revisão não substitui a escolha humana.

Aplicar 80/20: fazer uma verificação curta e suficiente para uma decisão reversível. Comparar no máximo duas opções relevantes por padrão. Só aprofundar quando houver risco de segurança, privacidade, perda de dados, custo difícil de reverter, ou evidência de que a conclusão pode mudar. Não implementar duas versões apenas para justificar uma opção.

Para cada decisão que muda comportamento, custo ou manutenção, registrar: **contexto e opções; evidência consultada; escolha e justificativa do humano; quem decidiu e data/hora com fuso; contrapartida; quando reavaliar**. Antes da aprovação, status “proposta”, sem preencher autor ou horário como se já houvesse decisão. Para detalhes locais e triviais, basta o PR ou diário. A decisão anterior continua visível se for substituída.

Alcance editorial pode desempatar, mas desejo de uso, adoção, busca e visualização são métricas diferentes. Não usar nenhum desses indicadores como prova de desempenho ou de audiência futura. Para este caso, o [survey de 2026](https://survey.stackoverflow.co/2026/technology/data/da-webframe) dá um sinal de interesse entre respondentes, não de buscas no Brasil. Formato inspirado no [ADR de Michael Nygard](https://cognitect.com/blog/2011/11/15/documenting-architecture-decisions.html).

## ADR 001: runtime do primeiro episódio

**Status: aceito.** Alessandro Garbiati, 10/12/2026, por volta de 19:06 (São Paulo, UTC−03).

**Opções:** Node.js e .NET. **Escolha: Node.js**. Motivo do autor: o primeiro episódio deve mostrar como ele avalia e entrega numa stack menos familiar, usando voz, revisão e testes. Uma stack mais conhecida pode ser explorada em outro episódio para investigar ganhos de tempo e manutenção; não há ganho presumido nem compromisso de refazer a POC.

**Contrapartida:** mais tempo potencial de aprendizado e revisão. Popularidade não é justificativa de desempenho. Medir o que o protótipo fez; só comparar desempenho de runtimes com experimentos equivalentes. **Reavaliar** se faltar suporte demonstrável ao contrato de entrega, ou se manutenção ou carga mostrarem um gargalo que mude a decisão.

O framework de tempo real (incluindo Socket.IO como opção) e a configuração da persistência são decisões separadas; PostgreSQL permanece a direção proposta para o benchmark.

Referências: [GitHub Spec Kit](https://github.github.com/spec-kit/), [SignalR em produção](https://learn.microsoft.com/pt-br/aspnet/core/signalr/scale?view=aspnetcore-10.0), [limitações do provedor SQLite do EF Core](https://learn.microsoft.com/ef/core/providers/sqlite/limitations).
