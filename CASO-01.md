# Caso 01 | Conversa privada entre usuários online

## Problema

Uma pessoa autenticada na demo precisa ver quem está online e iniciar uma conversa privada sem sair do sistema. Na primeira fatia, ela envia texto e emojis. A próxima fatia adiciona imagens e documentos sem ampliar a experiência para um produto de colaboração completo. A POC continua independente, com contas e arquivos fictícios.

- **Primeira fatia:** lista de presença, conversa 1:1, texto, emoji, histórico mínimo e os estados de envio combinados no [plano](PLANO.md). O cenário de entrada é escolher alguém online; se o destinatário cair durante o envio, preservar a mensagem aceita e recuperar na reconexão.
- **Segunda fatia:** anexos com indicador de progresso, conclusão, falha e retentativa. Proposta de lista inicial: PNG/JPEG, PDF, DOCX e XLSX. Restringir outros formatos, incluindo executáveis e arquivos com macros; validar do lado do servidor. Só os participantes podem baixar, mesmo conhecendo o link. Arquivos via HTTP, eventos da conversa pelo socket.
- **Depois:** grupos (previstos na POC, não na primeira fatia) e links ricos para telas, funcionalidades e requisições de outro sistema. Não construir chamadas, integração com sistemas internos nem permissões por organização agora.

## Discovery | O que a primeira versão deve provar

O [Slack documenta conversas diretas](https://slack.com/help/articles/212281468-Understand-direct-messages) e [anexos em DM](https://slack.com/help/articles/201330736-Add-files-to-Slack). O [Teams mostra progresso até o arquivo ficar disponível](https://support.microsoft.com/pt-br/teams/chat/send-a-file-picture-or-link-in-microsoft-teams). Essas referências ajudam a escolher a experiência, não revelam a implementação interna.

| Cenário | O que o usuário vê | Como provar |
| --- | --- | --- |
| Duas pessoas online | Presença atual e conversa privada com texto e emoji | Duas sessões de teste; texto e emoji chegam; uma terceira não lê o histórico |
| O destinatário cai durante o envio | Mensagem salva, mas não confirmada pelo destinatário | Desconectar e reconectar; a mesma mensagem aparece uma vez |
| Falha de envio e outra mensagem passa na frente | “Não enviada”; o remetente decide se tenta de novo | Reproduzir a sequência e conferir IDs, ordem e ausência de duplicata |
| Anexo em rede lenta | Progresso durante a transferência; arquivo disponível só depois de aceito | Simular rede lenta, cancelar e repetir; sem cartão de arquivo quebrado |
| Anexo recusado ou download sem acesso | Motivo claro para o remetente; acesso negado a terceiros | Arquivos fictícios, tipo e tamanho fora do limite, teste de autorização no download |

**Componente de upload em avaliação:** começar com seletor e progresso nativos para um arquivo por vez. Avaliar [Uppy Status Bar](https://uppy.io/docs/status-bar/) se fila, cancelamento ou retentativa justificarem a dependência. Em ambos os casos, progresso de transferência não é aprovação do arquivo; regras de formato e acesso ficam no servidor ([OWASP: uploads](https://cheatsheetseries.owasp.org/cheatsheets/File_Upload_Cheat_Sheet.html)).

## ADR 002 | Biblioteca de comunicação

**Status: proposta.** Node.js já foi escolhido; a biblioteca ainda depende de decisão humana.

- **Socket.IO (recomendação):** dá reconexão, eventos, salas e mecanismos de confirmação que evitam recriar a infraestrutura da primeira demo. Não é intercambiável com um cliente WebSocket puro e não garante entrega durável por padrão. Persistência e confirmação de recebimento pela aplicação seguem sendo critérios próprios.
- **WebSocket direto com `ws`:** faz sentido se o requisito for interoperar via protocolo WebSocket padrão ou controlar o transporte de perto. Teríamos de definir e manter mais do protocolo de aplicação, incluindo reconexão do cliente, salas e estados. Não presumir que isso deixa o produto final mais rápido.

**Reavaliar** se surgir um requisito concreto de interoperabilidade ou se a medição apontar custo atribuível à camada de transporte. Não implementar as duas opções apenas para responder ao ADR.

Fontes: [Socket.IO](https://socket.io/docs/v4/), [garantias de entrega do Socket.IO](https://socket.io/docs/v4/delivery-guarantees/), [projeto ws](https://github.com/websockets/ws).

## Registro do episódio

Começou numa conversa por voz com Malloc: especificar o comportamento, justificar escolhas, revisar o código e medir o que saiu. O [método](METODO.md) define como registrar cada decisão humana e suas evidências. Ainda não existe implementação nem resultado de benchmark.
