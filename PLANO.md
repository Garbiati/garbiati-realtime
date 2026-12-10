# Engenharia em Voz Alta | Garbiati Realtime

Uma POC pessoal e independente para descobrir a menor solução de comunicação em tempo real que atende à carga proposta. Nada de código, dados, segredos ou detalhes internos de terceiros. Não é um serviço pronto para produção.

## Primeira entrega

Baseline em ASP.NET Core com SignalR: duas identidades fictícias, presença e notificação efêmera. Instruções para subir localmente e reproduzir os testes. Sem chat, anexos, banco, persistência ou deploy. Comparar WebSocket direto e um servidor pronto em contêiner apenas sob as mesmas condições; não construir três produtos completos.

## Prova de aceite

1. Uma notificação chega ao destinatário autorizado; organizações fictícias distintas não recebem eventos fora do seu escopo.
2. Simular desconexão e reinício local. Medir recuperação, convergência de presença, perdas e duplicatas. Não confundir reconexão com garantia de entrega.
3. Rodar 200 usuários virtuais apenas em ambiente próprio. Fixar antes as metas e o perfil de carga. Registrar duração, conexões efetivas, frequência e tamanho dos eventos, latência p50/p95, falhas, CPU e memória.
4. Revisar o código e repetir os testes. Publicar resultados bons ou ruins com versão, ambiente e limites. Uma futura adaptação a um produto real requer revisão e aprovação separadas.

## Diário de decisão

Por decisão: intenção ditada (resumo revisado, nunca a transcrição bruta), alternativas, decisão humana, mudança, teste e resultado. Registrar ferramenta, modelo e tokens quando verificáveis; senão, tempo, rodadas e métricas disponíveis. Nada de credenciais ou material privado no diário.
