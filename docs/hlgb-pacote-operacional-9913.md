# Pacote operacional v99.13
- Corte: ordenação por urgência/quantidade e identificação de peças sem quantidade confirmada; histórico mostra soma conhecida. Nenhuma mudança de grade.
- Notas: evidência WAL requer leitura local e IndexedDB bem-sucedidas e probe de até 120 s, como na prévia financeira. Sem esconder nota por prova vencida.
- Acertos: prévia e busca invalidadas em troca de usuário/autenticação; remove botão inoperante dentro do iframe.
- Financeiro/RH: filtros de consulta em memória por usuário/página; invalidação de resultados assíncronos quando filtros mudam; navegação programática observada. Não grava valores nem calendário. 
Testes de regressão ampliados para Corte, notas e acertos; CI integral da PR. Sem uso ou alteração do Supabase. Restam testes reais, modularização, mobile, demais funções do Plano Mestre.
