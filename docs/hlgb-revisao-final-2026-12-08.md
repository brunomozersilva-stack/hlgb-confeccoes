# HLGB comercial — revisão de fechamento (08/12/2026)

Base revisada: 57b69f932fe5535c4a7ada5182a2fd8a29c2a704, publicada em Pages 47893582189. Não é autorização para alterar dados de negócio, desabilitar permissões ou apagar WAL. A versão posterior inclui correção do filtro Hub e simplificação visual.

## Inventário de redundância

Foram examinadas as 33 seções base de app9240.html, 123 botões com onclick entre a primeira seção e </main>, e IDs nesse trecho (nenhum duplicado). O inventário não abrange automaticamente todos os controles criados por scripts depois de login. Em 33 telas × oito viewports × dois motores, o teste estático retornou zero achados. Ações idênticas no markup base: newPurchase() (3, sendo duas em Compras e uma em Financeiro); newEmployee() (2, em Funcionários e Folha). Não confundir a repetição de um controlador com um atalho legítimo.

| Tarefa | Passo anterior | Revisão / passo equivalente | Histórico e aceite |
|---|---|---|---|
| Abrir área no celular | Abrir grupo, depois buscar destino | Buscar diretamente páginas autorizadas em grupos fechados | Permissão verificada novamente ao clicar. Sem mudança de dados. |
| Consultar folha no Hub | Abrir Folha e escolher competência manualmente | Pesquisa Hub → Abrir Folha da competência | Somente navegação. Mesmo calendário e competência de origem. |
| Nova nota de compra | Dois botões newPurchase() na mesma tela | Atalho principal preservado; segundo oculto apenas quando o principal está presente e habilitado. Reversível pelo atributo body data-hlgb-show-legacy-shortcuts="true". | Não exclui botão/handler. Atalho no Financeiro mantido. Teste de fallback e de chamada única. |
| Cadastro de funcionário | Atalho na Folha e cadastro em Funcionários | Manter ambos: acesso entre áreas é útil | Mesma função e histórico. Não remover sem prova de uso. |
| Separação / Corte / Produção | Pesquisar pedido, escolher modelo, conferir grade, pesar, definir destino | Manter etapas de conferência; lista de Corte única, atalhos e impressão existentes | Conferir Juliana/Lindsey, corte interno, grade, pesagem, checklist, destino e sobras. |
| Corte conjunto | Compatibilidade, simulação, peso, fichas e sobras | Manter as etapas que produzem evidência e rastreabilidade | Sem unir registros de pedidos indevidamente; validar peso e saldos. |
| Notas / recebimentos | Montagem, confirmação, anexos, baixa | Central em Notas; preservar ações de montagem e baixa | Confirmar PDF, JPEG quando aplicável, data, forma e total no Hub. |
| Acertos | Seleção, ajuste, confirmação, recibo | Usar consolidado semanal e histórico existente | Não retirar conferência de valor, seleção, comprovante ou proteção de duplicidade. |
| Hub Geral e fornecedor | Lançamentos, previsão, acordo, pagamento | Manter projeção separada de realizado e acordo de fornecedor vinculado | Testar competência, realização, saldo e ausência de dupla baixa. |
| RH / Folha | Apuração, revisão, pagamento | Cartões mobile; data e forma efetiva, histórico e conferência do quinto dia útil | Não apagar aprovações ou cálculo; validar feriados locais e valores. |
| Auditor e Bot | Controles legados concorrentes | Auditor único, Bot separado, diagnóstico unificado | Testar exportação, sem limpeza automática de WAL pendente. |
| Produtos / Audaces | Buscar modelo, anexar arquivo, visualizar | Histórico, checklist e arquivo DXF por camadas | Sem inferir peças/encaixe/sobra; precisa arquivo real e escala confirmada. |
| Atualizar / sincronizar | Atualização manual em algumas telas | Preservar contingência; não confundir renderização com confirmação remota | Teste real em duas sessões; não apagar fila local. |

## Roteiro único para aceite no ambiente comercial

1. Abrir URL comercial existente no Safari e Chrome; verificar versão, tempo de abertura, navegação sem saltos, login e indicadores de sincronização. Não limpar cache/IndexedDB/WAL pendente.
2. Pedidos: busca, grade, Separação e Notas exclusivamente em Notas. Corte: checklist antes/depois de cortar, pesagem, ajuste de grade, interno e destino de facção; conferir Juliana e Lindsey sem recriar registros.
3. Corte Conjunto e sobras: selecionar dois cortes compatíveis, conferir prévia, impressão, peso e histórico. Não confirmar um movimento fictício na base comercial.
4. Acertos: normal, avulso, consolidado, edição individual de quantidade/valor, histórico, recibo e baixa única. Conferir dados reais antes de qualquer pagamento.
5. Folha / Hub: competência dezembro, total pago informado no diagnóstico de 07/12: R$ 51.791,23 (R$ 28.758,92 na semana anterior + R$ 23.032,31 em 07/12); pagamentos posteriores podem alterar esses números. Conferir data efetiva, meio informado, resumo semanal/mensal, Hub Geral e fornecedor. Não pagar novamente para testar. Atalho Hub → Folha deve abrir competência correta.
6. RH: férias/provisões, vales/compras, passagem, ponto, registros e relatório de contabilidade. Conferir valores conhecidos e permissões.
7. Mobile: navegar por busca sem expandir categorias, abrir Folha, formulários Hub e Corte, verificar botões Salvar/Cancelar/Imprimir sem cobertura.
8. Auditor/Bot: apenas um controle Auditar e corrigir, Bot separado, exportação de diagnóstico completo e relatório de saúde. Verificar a fila WAL por leitura; não executar limpeza ou replay sem evidência.
9. Compras: verificar que o mesmo cadastro permanece disponível na página e Financeiro, dois conferentes preservados, nenhuma nota criada pelo teste de navegação.
10. Audaces: anexar/visualizar um arquivo exportado conhecido, verificar camadas, escala e hash. Encaixe geométrico real permanece bloqueado pela falta de amostra confirmada.

## Limites da revisão
O inventário estático e testes automatizados não comprovam a experiência com dados reais, função de cada usuário, desempenho em rede local, nem que todas as operações antigas foram conciliadas. Não retirar etapas de segurança (ACK, WAL, conferência, assinatura, confirmação, impressão, permissão). Não fechar a issue #279 de encaixe sem arquivo de origem. A revisão de redundância base foi realizada; decisões de remoção de telas dinâmicas ficam condicionadas ao aceite dos funcionários.
