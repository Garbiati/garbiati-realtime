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

Aplicar 80/20: fazer uma verificação curta e suficiente para uma decisão reversível. Comparar no máximo duas opções relevantes por padrão. Só aprofundar quando houver risco de segurança, privacidade, perda de dados, custo difícil de reverter, ou evidência de que a conclusão pode mudar. Não implementar duas versões apenas para justificar uma opção.

Para cada decisão que muda comportamento, custo ou manutenção, registrar: **contexto e opções; evidência consultada; escolha e justificativa do humano; quem decidiu e data/hora com fuso; contrapartida; quando reavaliar**. Antes da aprovação, status “proposta”, sem preencher autor ou horário como se já houvesse decisão. Para detalhes locais e triviais, basta o PR ou diário. A decisão anterior continua visível se for substituída.

Alcance editorial pode desempatar, mas desejo de uso, adoção, busca e visualização são métricas diferentes. Não usar nenhum desses indicadores como prova de desempenho ou de audiência futura. Para este caso, o [survey de 2026](https://survey.stackoverflow.co/2026/technology/data/da-webframe) dá um sinal de interesse entre respondentes, não de buscas no Brasil. Formato inspirado no [ADR de Michael Nygard](https://cognitect.com/blog/2011/11/15/documenting-architecture-decisions.html).

## Decisão 001: tecnologia da primeira fatia

**Status: proposta reaberta; a tecnologia da aplicação não foi aprovada.** A comparação anterior de bancos era dentro de uma hipótese em .NET. PostgreSQL é a direção sugerida para o experimento de carga. Fazer uma comparação documental curta entre .NET/SignalR e Node/Socket.IO. Escolher uma primeira stack com justificativa explícita. Uma segunda implementação é opcional; se realizada para comparar desempenho, manter o mesmo contrato de comportamento, persistência, carga e critérios de recuperação. Familiaridade e futura integração entram como custos e benefícios separados, não como evidência de desempenho.

- **A (recomendada):** uma aplicação ASP.NET Core + SignalR, uma página HTML/JS simples e EF Core com SQLite para histórico local. Anexos na etapa seguinte, via HTTP, com armazenamento local e autorização de participantes. Um processo; nada de Redis, microserviços ou nuvem agora.
- **B:** mesma aplicação e interface, mas PostgreSQL desde o começo. Faz sentido se a primeira rodada também precisar representar gravações concorrentes ou um banco compartilhado entre instâncias; acrescenta um serviço pra configurar e operar.

A primeira fatia prova presença, mensagem privada e recuperação do histórico. As demais partes do aceite seguem no plano. Reavaliar o banco se a carga representativa indicar contenção nas gravações ou se a execução precisar de mais de uma instância. Registrar antes o perfil da carga e o limite aceitável; não atribuir ao transporte um gargalo da persistência.

Referências: [GitHub Spec Kit](https://github.github.com/spec-kit/), [SignalR em produção](https://learn.microsoft.com/pt-br/aspnet/core/signalr/scale?view=aspnetcore-10.0), [limitações do provedor SQLite do EF Core](https://learn.microsoft.com/ef/core/providers/sqlite/limitations).
