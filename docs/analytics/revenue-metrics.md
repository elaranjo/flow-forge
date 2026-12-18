# Métricas de receita e previsão

## Definições

- **Taxa de ganho por ciclo:** ciclos WON / (ciclos WON + ciclos LOST), pela data do evento de fechamento. Negócios abertos ficam fora do denominador; reaberturas iniciam um novo ciclo.
- **Taxa de ganho por valor:** valor ganho / (valor ganho + valor perdido), sempre agrupado por moeda ISO. Valores sem moeda permanecem visíveis como pendentes e não entram em uma taxa monetária.
- **Conversão de leads:** coorte pelo mês de criação, conversão observada até 30 dias depois. Coortes que ainda não completaram a janela são exibidas como imaturas, sem taxa publicada.
- **Ciclo comercial:** dias entre criação ou reabertura e fechamento, exibidos pela mediana e P90. A média isolada não é usada para esconder valores extremos.
- **Cobertura do pipeline:** valor elegível por moeda dividido por uma meta explicitamente configurada para o mesmo período e escopo. Sem meta, a razão fica indisponível.
- **Previsão ponderada:** oportunidades abertas por mês esperado de fechamento multiplicadas pela probabilidade configurada para a etapa. Etapas sem probabilidade configurada aparecem na cobertura/exclusões, sem assumir zero.
- **WAPE e viés:** erro absoluto agregado e erro assinado sobre o realizado, por moeda e horizonte de 30, 60 ou 90 dias. São publicados somente com pelo menos quatro períodos mensais distintos e realizado diferente de zero.

Todas as datas de relatório usam o fuso horário configurado pelo tenant. Moedas nunca são somadas nem convertidas automaticamente. Os filtros de data, moeda, responsável, pipeline, atualidade e completude aparecem junto da definição e são reutilizados no drill-down e no CSV.

## Configuração de receita

Um administrador deve definir o fuso de relatório e a moeda padrão. A moeda padrão só se aplica a novos negócios em que a moeda não foi informada; ela não resolve dados históricos. Para resolver valores legados, revise a moeda realmente usada nesses registros e confirme a ação na tela **Configurações → Receita**. A confirmação atribui a moeda aos registros legados sem alterar o valor; a ação é administrativa e deve ser feita apenas quando os valores compartilharem a mesma moeda.

Configure probabilidade e limite de envelhecimento em cada etapa do pipeline. Uma probabilidade não configurada é diferente de uma probabilidade explicitamente definida como zero. Metas podem ser configuradas por tenant, pipeline, responsável ou equipe, com período e moeda correspondentes.

## Histórico e retenção

O histórico de previsão começa na primeira captura semanal bem-sucedida após a implantação e a configuração das moedas. Não há reconstrução de previsões históricas a partir dos valores atuais do negócio. Capturas guardam entradas e premissas originais e são imutáveis; relatórios de precisão só começam quando existem períodos realizados suficientes. Capturas são retidas por 24 meses; depois disso, elas e suas entradas podem ser removidas pela rotina de retenção.

## Diferenças em relação às métricas anteriores

A taxa antiga podia incluir negócios abertos no total de negócios e usar o estado atual como se fosse um resultado histórico. A nova taxa usa ciclos explicitamente fechados. Valores de moeda desconhecida deixam de participar de totais e taxas monetárias até serem resolvidos. A previsão antiga não separava claramente pipeline, cenários e receita realizada; agora a receita ganha é exibida separadamente e não é adicionada ao pipeline aberto. Esses ajustes podem alterar números históricos sem representar uma mudança de desempenho.

## Implantação e rollback

1. Aplicar a migração aditiva e gerar o cliente Prisma.
2. Implantar API, worker e Web juntos para manter o contrato de valor decimal em string e os novos campos dos negócios.
3. Configurar fuso, moeda e metas; revisar e resolver moedas legadas conscientemente.
4. Confirmar que o worker registrou o agendador semanal. Registrar a data da primeira captura como início da série de precisão.
5. Em rollback, pausar o worker de analytics e ocultar as novas telas/rotas. Manter os campos decimais e tabelas históricas; não converter de volta para ponto flutuante nem apagar snapshots manualmente. Corrigir a causa e reativar as rotinas em um rollout posterior.
