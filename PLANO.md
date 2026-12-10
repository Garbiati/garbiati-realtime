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
4. Rodar 200 usuários virtuais em ambiente próprio. Fixar metas e perfil antes do teste; registrar conexões efetivas, duração, volume, p50/p95 de entrega, falhas, CPU e memória. Documentar como subir, rodar os testes e reproduzir o resultado. Não publicar números ou resultados sem revisão humana.

## Diário de decisão

Por decisão: intenção ditada (resumo revisado, nunca a transcrição bruta), alternativas, decisão humana, mudança, teste e resultado. Registrar ferramenta, modelo e tokens quando verificáveis; caso contrário, tempo, rodadas e métricas disponíveis. Uma eventual adaptação a outro produto é uma etapa separada, sujeita às próprias aprovações.
