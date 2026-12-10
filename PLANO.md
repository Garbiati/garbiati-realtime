# Engenharia em Voz Alta | Garbiati Realtime

Uma POC pessoal e independente de comunicação em tempo real, inspirada no básico do Slack e do Teams. Só identidades e arquivos fictícios, sem material interno de terceiros. Não é um serviço pronto para produção.

## O que significa pronto

1. **Presença:** usuários autenticados na demo conseguem ver quem está online. Não há separação por empresa. Uma etiqueta fictícia de organização pode entrar depois, sem afetar acesso ou visibilidade.
2. **Conversas:** enviar texto em uma conversa privada entre duas pessoas e criar conversas em grupo com três pessoas. Só participantes podem ver a conversa e seu histórico. Após recarregar ou reconectar, o histórico pode ser recuperado sem duplicatas.
3. **Anexos:** enviar e baixar imagens e documentos, começando por PNG/JPEG, PDF e DOC/DOCX. Aplicar limites de tamanho, validação de tipo e acesso restrito aos participantes, inclusive pelo link direto. Testar só com arquivos fictícios. Outros formatos e upload de vídeo são opcionais; chamadas de áudio e vídeo estão fora.

## Ordem de implementação

1. Começar localmente com ASP.NET Core e SignalR: uma interface web simples, duas identidades fictícias, presença, conversa privada com texto e histórico mínimo.
2. Adicionar o terceiro usuário, grupos e anexos. Usar o canal em tempo real para sinalizar mensagens; transferir arquivos via HTTP com autorização, sem passar conteúdo pelo socket.
3. Simular desconexão e reinício local. Medir recuperação e convergência de presença, perdas e duplicatas. Comparar alternativas apenas se o baseline trouxer um motivo mensurável.
4. Medir **usuários conversando ao mesmo tempo**, não apenas conexões abertas. Subir a carga em degraus (10, 100, 1.000, 10.000 e adiante só se houver capacidade e autorização), exclusivamente em ambiente próprio. Fixar antes a frequência de mensagens por usuário, a distribuição das conversas, a duração e os limites de latência e falhas. Registrar usuários ativos, mensagens enviadas e entregues por segundo, p50/p95/p99 de entrega, perdas, duplicatas, CPU e memória. Anotar o maior degrau que passou e o primeiro gargalo, inclusive se for no gerador de carga. Documentar como reproduzir. Um milhão é uma hipótese, não uma meta garantida. Comparar com outra implementação somente sob condições equivalentes. Não publicar resultados sem revisão humana.

### Metas de latência da primeira rodada

Metas aprovadas: **p95 ≤ 1 segundo** e **p99 ≤ 3 segundos** para entrega de mensagens de texto. Medir do envio pelo cliente até o recebimento pelo cliente destinatário, não até a confirmação do servidor. Informar o número de entregas esperadas, recebidas, perdidas e duplicadas. Perdas e timeouts contam como falhas, não como amostras a descartar silenciosamente; a regra global de aprovação por falhas ainda será definida antes da execução. Registrar latência e falhas separadamente por degrau.

## Diário de decisão

Por decisão: intenção ditada (resumo revisado, nunca a transcrição bruta), alternativas, decisão humana, mudança, teste e resultado. Registrar ferramenta, modelo e tokens quando verificáveis; caso contrário, tempo, rodadas e métricas disponíveis. Uma eventual adaptação a outro produto é uma etapa separada, sujeita às próprias aprovações.
