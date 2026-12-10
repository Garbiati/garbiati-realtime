# Engenharia em Voz Alta | Método

O [plano](PLANO.md) define o que precisa funcionar. Este documento registra como saímos da conversa para o código e para uma prova reproduzível. GitHub é a fonte de verdade; a conversa por voz é o ponto de partida.

## Um ciclo por fatia

1. **Definir:** problema, exemplo de uso, critério verificável e o que fica fora.
2. **Decidir:** no máximo duas opções relevantes. Registrar a recomendação, o que ela perde, quem aprovou e quando reconsiderar. Status: proposta, aceita ou revista.
3. **Executar:** uma fatia pequena por PR, com referência à decisão. Um agente implementa; revisão independente confere o diff e os critérios. Aprovação é humana.
4. **Demonstrar:** registrar o comando ou roteiro reproduzível, ambiente, resultado real, limitações e próxima decisão. Resumir a intenção ditada; não publicar áudio, prompts brutos ou informações privadas.

Começamos com estes dois arquivos. Separar decisões em `docs/decisoes/` e evidências em `docs/testes/` quando houver conteúdo suficiente, sem criar pastas só por criar.

## Decisão 001: tecnologia da primeira fatia

**Status: proposta, aguardando decisão humana.**

- **A (recomendada):** uma aplicação ASP.NET Core + SignalR, uma página HTML/JS simples e EF Core com SQLite para histórico local. Anexos na etapa seguinte, via HTTP, com armazenamento local e autorização de participantes. Um processo; nada de Redis, microserviços ou nuvem agora.
- **B:** mesma aplicação e interface, mas PostgreSQL desde o começo. Faz sentido se a primeira rodada também precisar representar gravações concorrentes ou um banco compartilhado entre instâncias; acrescenta um serviço pra configurar e operar.

A primeira fatia prova presença, mensagem privada e recuperação do histórico. As demais partes do aceite seguem no plano. Reavaliar o banco se a carga representativa indicar contenção nas gravações ou se a execução precisar de mais de uma instância. Registrar antes o perfil da carga e o limite aceitável; não atribuir ao transporte um gargalo da persistência.

Referências: [GitHub Spec Kit](https://github.github.com/spec-kit/), [SignalR em produção](https://learn.microsoft.com/pt-br/aspnet/core/signalr/scale?view=aspnetcore-10.0), [limitações do provedor SQLite do EF Core](https://learn.microsoft.com/ef/core/providers/sqlite/limitations).
