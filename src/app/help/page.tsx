'use client'
import { useState, useEffect, useRef } from 'react'
import Link from 'next/link'
import { AppLayout } from '@/components/layout/AppLayout'
import { RELEASES_URL } from '@/lib/version'
import { useBreakpoint } from '@/hooks/useBreakpoint'

// ── primitives ──────────────────────────────────────────────────────────────

function Kbd({ children }: { children: string }) {
  return (
    <kbd style={{
      display: 'inline-flex', alignItems: 'center', justifyContent: 'center',
      padding: '1px 6px', borderRadius: 5,
      border: '1px solid var(--border)',
      backgroundColor: 'var(--muted)',
      color: 'var(--muted-foreground)',
      fontSize: 11, fontWeight: 600, lineHeight: 1.7,
    }}>
      {children}
    </kbd>
  )
}

function Keys({ keys }: { keys: string[] }) {
  return (
    <span style={{ display: 'inline-flex', gap: 3, alignItems: 'center', flexWrap: 'wrap' }}>
      {keys.map((k, i) => (
        <span key={i} style={{ display: 'inline-flex', gap: 3, alignItems: 'center' }}>
          {i > 0 && <span style={{ color: 'var(--muted-foreground)', fontSize: 10 }}>+</span>}
          <Kbd>{k}</Kbd>
        </span>
      ))}
    </span>
  )
}

function Section({ id, title, children }: { id: string; title: string; children: React.ReactNode }) {
  return (
    <section id={id} style={{ marginBottom: 48, scrollMarginTop: 24 }}>
      <h2 style={{
        fontSize: 16, fontWeight: 600, color: 'var(--foreground)',
        margin: '0 0 16px', paddingBottom: 10,
        borderBottom: '1px solid var(--border)',
      }}>
        {title}
      </h2>
      {children}
    </section>
  )
}

function Tip({ icon, title, body }: { icon: string; title: string; body: React.ReactNode }) {
  return (
    <div style={{
      display: 'flex', gap: 14, padding: '13px 15px',
      borderRadius: 10, border: '1px solid var(--border)',
      backgroundColor: 'var(--muted)', marginBottom: 8,
    }}>
      <span style={{ fontSize: 20, lineHeight: 1.5, flexShrink: 0, marginTop: 1 }}>{icon}</span>
      <div>
        <div style={{ fontSize: 13, fontWeight: 600, color: 'var(--foreground)', marginBottom: 3 }}>{title}</div>
        <div style={{ fontSize: 13, color: 'var(--muted-foreground)', lineHeight: 1.65 }}>{body}</div>
      </div>
    </div>
  )
}

function Tag({ children }: { children: string }) {
  return (
    <span style={{
      display: 'inline-block', padding: '1px 8px', borderRadius: 20,
      backgroundColor: 'color-mix(in srgb, var(--primary) 10%, transparent)',
      border: '1px solid color-mix(in srgb, var(--primary) 20%, transparent)',
      color: 'var(--primary)', fontSize: 11, fontWeight: 500,
    }}>{children}</span>
  )
}

// ── TOC ─────────────────────────────────────────────────────────────────────

const SECTIONS = [
  { id: 'getting-started',  label: '🧭 Primeiros passos' },
  { id: 'dashboard',        label: '🏠 Painel' },
  { id: 'notes',            label: '📑 Notas' },
  { id: 'editor',           label: '✏️ Editor de notas' },
  { id: 'wikilinks',        label: '⬡ Vínculos e referências' },
  { id: 'people',           label: '👥 Pessoas e conversas individuais' },
  { id: 'bookmarks',        label: '🔖 Favoritos' },
  { id: 'tasks',            label: '✅ Tarefas' },
  { id: 'graph',            label: '🌐 Grafo do conhecimento' },
  { id: 'ai',               label: '✨ Recursos de IA' },
  { id: 'meetings',         label: '🎙️ Reuniões e voz' },
  { id: 'tags',             label: '🏷️ Etiquetas' },
  { id: 'search',           label: '🔍 Busca e paleta de comandos' },
  { id: 'import-export',    label: '📦 Importação e exportação' },
  { id: 'shortcuts',        label: '⌨️ Atalhos de teclado' },
  { id: 'whats-new',        label: '✨ Histórico de versões' },
]

const sectionContent = (
    <div style={{ maxWidth: 660 }}>

            {/* GETTING STARTED */}
            <Section id="getting-started" title="🧭 Primeiros passos">
              <Tip icon="1️⃣" title="Crie sua primeira nota"
                body={<>Abra <Link href="/notes" style={{ color: 'var(--primary)', textDecoration: 'underline', textUnderlineOffset: 2 }}>Notas</Link> e clique em <strong>Nova nota</strong>. Escolha um modelo ou comece em branco. A nota é salva enquanto você digita; o ponto verde no canto superior confirma que ela foi salva.</>}
              />
              <Tip icon="2️⃣" title="Crie um vínculo"
                body={<>Em uma nota, digite <Kbd>[[</Kbd> e comece a escrever o título de outra nota para vinculá-la. Esses vínculos ajudam a encontrar relações entre informações.</>}
              />
              <Tip icon="3️⃣" title="Vincule notas a pessoas, tarefas e favoritos"
                body={<>Abra uma nota e clique em <strong>Vincular item</strong> no painel direito. Você também pode criar vínculos pelo <Link href="/graph" style={{ color: 'var(--primary)', textDecoration: 'underline', textUnderlineOffset: 2 }}>Grafo</Link>. O perfil de cada pessoa reúne as notas, tarefas e favoritos vinculados a ela.</>}
              />
              <Tip icon="4️⃣" title="Veja como o grafo se forma"
                body={<>Abra o <Link href="/graph" style={{ color: 'var(--primary)', textDecoration: 'underline', textUnderlineOffset: 2 }}>Grafo</Link> depois de vincular algumas notas. Cada vínculo aparece como uma linha entre os itens.</>}
              />
            </Section>

            {/* DASHBOARD */}
            <Section id="dashboard" title="🏠 Painel">
              <Tip icon="📊" title="Organização do conhecimento"
                body="Veja quantas notas e favoritos salvou nesta semana e na anterior, quantos temas diferentes usou e qual porcentagem das notas tem pelo menos uma etiqueta. O gráfico cobre 14 dias. A sequência de atividade aparece abaixo. Toque ou passe o ponteiro sobre um indicador para ver a explicação."
              />
              <Tip icon="🔥" title="Sequência de atividade"
                body="O selo aparece após dois dias seguidos de atividade. O ícone muda com a duração da sequência: ✨ 2–3 dias → ⚡ 4–6 → 🔥 7–13 → 🏆 14–20 → 👑 21 ou mais."
              />
              <Tip icon="🧹" title="Itens para revisar"
                body="Veja notas sem edição há pelo menos 30 dias, favoritos antigos e notas vazias. Cada categoria mostra seu total."
              />
              <Tip icon="🏷️" title="Sugestões de etiquetas com IA"
                body="Com a IA configurada, gere sugestões para todas as notas e favoritos sem etiqueta de uma vez. A IA usa suas etiquetas atuais como referência. Revise as sugestões de cada item e aplique as selecionadas."
              />
              <Tip icon="🔮" title="Itens fora do índice"
                body="Se itens criados antes da configuração da IA ainda não foram indexados, o painel mostra uma faixa amarela. Abra Configurações de IA e selecione Criar índice de busca."
              />
              <Tip icon="🌅" title="Resumo com IA"
                body="Escolha Hoje ou Esta semana e clique em Gerar. O resumo reúne notas recentes, tarefas abertas e favoritos, com observações e uma lista de ações prioritárias. Você pode gerar outro a qualquer momento."
              />
              <Tip icon="🎯" title="Próxima prioridade"
                body="O painel mostra primeiro a tarefa atrasada mais urgente. As tarefas restantes são ordenadas por prazo e depois por prioridade."
              />
              <Tip icon="✅" title="Tarefas abertas"
                body="O painel Tarefas abertas lista todas as tarefas em andamento ou a fazer, por data de criação."
              />
              <Tip icon="⚡" title="Conexões para explorar"
                body="O painel usa busca semântica por IA para encontrar notas, tarefas e favoritos com temas próximos aos da última nota editada. Toque no ícone ⓘ para entender como ele funciona."
              />
              <Tip icon="🔗" title="Conexões entre notas"
                body="O painel sugere pares de notas a partir de palavras em comum nos títulos e nas etiquetas. A comparação roda no navegador e não precisa de IA."
              />
              <Tip icon="⚡" title="Ações rápidas"
                body={<>No rodapé do painel, use <strong>Nova nota</strong>, <strong>Adicionar pessoa</strong>, <strong>Nova tarefa</strong>, <strong>Salvar favorito</strong> ou <strong>Ver grafo</strong>. Os atalhos também estão disponíveis em <Keys keys={['Ctrl', 'K']} />.</>}
              />
            </Section>

            {/* NOTES LIST */}
            <Section id="notes" title="📑 Notas">
              <Tip icon="🔲" title="Visualização em grade ou lista"
                body="Use os ícones no canto superior direito da página Notas para alternar entre grade e lista. Sua preferência é salva."
              />
              <Tip icon="🗂️" title="Filtrar por tipo"
                body="Use as abas Todos, Texto formatado, Texto simples ou Lista de tarefas. Uma nota do tipo Lista de tarefas começa com itens marcáveis."
              />
              <Tip icon="↕️" title="Ordenar e agrupar"
                body="Ordene pela última edição, data de criação, título de A a Z ou ordem manual. Agrupar por etiqueta permite recolher os grupos. Notas sem etiqueta aparecem no fim."
              />
              <Tip icon="📌" title="Fixar notas"
                body="Passe o ponteiro pelo cartão e clique no alfinete, ou clique com o botão direito e escolha Fixar nota. Notas fixadas ficam em destaque no topo em qualquer ordem."
              />
              <Tip icon="↕️" title="Arraste para reordenar"
                body={<>Selecione <strong>Ordem manual</strong> e arraste os cartões. A ordem é salva na conta e aparece em outros dispositivos. Notas fixadas continuam no topo.</>}
              />
              <Tip icon="🖱️" title="Menu de contexto"
                body={<>Clique com o botão direito em uma nota para <strong>fixar ou desafixar</strong>, <strong>mover para um caderno</strong>, <strong>duplicar a nota</strong> ou <strong>excluir</strong>.</>}
              />
              <Tip icon="📓" title="Cadernos"
                body="A barra lateral de Notas mostra os cadernos e o total de notas em cada um. Use + para criar um caderno, arraste para reordenar ou clique com o botão direito para renomear ou excluir. Cada nota pertence a um caderno por vez."
              />
              <Tip icon="🔍" title="Busca enquanto você digita"
                body="O campo de busca em Notas filtra títulos e conteúdo em tempo real. Para buscar em todos os tipos de conteúdo, use Ctrl+K."
              />
              <Tip icon="🗑" title="Lixeira e recuperação"
                body={<>As notas excluídas vão para a <strong>Lixeira</strong>. Abra a <strong>Lixeira</strong> em Notas para recuperar uma nota, excluí-la definitivamente ou esvaziar tudo. O prazo é de 30 dias; as notas vencidas são removidas ao abrir a lixeira.</>}
              />
            </Section>

            {/* EDITOR */}
            <Section id="editor" title="✏️ Editor de notas">
              <Tip icon="💾" title="Indicador de salvamento automático"
                body="O ponto ao lado do título mostra o estado: verde quando salvo, amarelo durante o salvamento e vermelho se houver erro."
              />
              <Tip icon="🎯" title="Modo foco"
                body="Use o botão de expansão na barra do editor ou no canto superior direito para esconder a barra lateral e o cabeçalho. Clique novamente para sair."
              />
              <Tip icon="📐" title="Modelos"
                body={<>Ao criar uma nota, escolha um modelo. Reabra o seletor em <strong>Modelos</strong>. As opções são <strong>Notas de reunião</strong>, <strong>1-on-1</strong>, <strong>Reunião diária</strong>, <strong>Revisão semanal</strong>, <strong>Registro de decisão</strong>, <strong>Plano de projeto</strong>, <strong>Relato de erro</strong>, <strong>Feedback</strong> e <strong>Nota em branco</strong>. Modelos com data preenchem o dia atual automaticamente.</>}
              />
              <Tip icon="/" title="Comandos de barra"
                body={<>Digite <Kbd>/</Kbd> no editor para inserir títulos, listas com marcadores, numeradas ou de tarefas, citações, blocos de código, destaques de informação ou aviso, divisores, tabelas e imagens.</>}
              />
              <Tip icon="🔤" title="Barra de texto formatado"
                body={<>Além dos níveis de título, ajuste a <strong>fonte do conteúdo</strong>, a <strong>cor do texto</strong> e o <strong>realce</strong>. A barra também oferece formatação, alinhamento, listas, citações, código, tabelas, imagens, vínculos e modo Markdown.</>}
              />
              <Tip icon="🎨" title="Cor do texto e realce"
                body="Clique no T ou no marcador para abrir as cores. Você pode escolher um tom pronto ou ajustar um tom personalizado. As últimas cinco cores personalizadas ficam disponíveis na paleta; os realces mostram uma prévia com Aa."
              />
              <Tip icon="🏷️" title="Cores das notas"
                body="Clique com o botão direito na nota para escolher vermelho, laranja, amarelo, verde, verde-azulado, azul, roxo ou rosa. A cor aparece na borda e no fundo. Selecione a mesma cor novamente para limpar."
              />
              <Tip icon="📝" title="Edição em Markdown"
                body="Clique em Markdown para abrir o código-fonte da nota e ver os atalhos de sintaxe. Volte para Texto formatado quando quiser."
              />
              <Tip icon="📋" title="Colagem com ou sem formatação"
                body={<>A barra alterna entre <strong>Colar com formatação e Colar sem formatação</strong>. Em <strong>Colar com formatação</strong>, títulos, negrito, listas e vínculos são preservados quando seguros. <strong>Colar sem formatação</strong> mantém só o texto. A preferência é salva.</>}
              />
              <Tip icon="🗂" title="Sumário da nota"
                body={<>O painel <strong>Estrutura</strong> reúne os títulos de nível 1 a 4 e é atualizado enquanto você escreve. Clique em um título para ir até ele. Sua preferência de exibição é salva.</>}
              />
              <Tip icon="⬇️" title="Exportar para Markdown ou PDF"
                body={<>Use <strong>.md</strong> para baixar o Markdown. <strong>PDF</strong> abre uma versão pronta para impressão; no navegador, escolha <em>Salvar como PDF</em>.</>}
              />
              <Tip icon="🌳" title="Subnotas"
                body="O painel direito permite criar subnotas já vinculadas à nota atual. Use o caminho no topo para navegar pela hierarquia."
              />
              <Tip icon="📊" title="Contagem de palavras e tempo de leitura"
                body="A barra de status do editor mostra o total de palavras, caracteres e o tempo estimado de leitura."
              />
              <Tip icon="✨" title="IA: assistência ao selecionar texto"
                body="Selecione um trecho e clique no botão de IA para corrigir a gramática, reescrever, expandir, encurtar, organizar em tópicos, extrair tarefas ou explicar. A resposta aparece enquanto é gerada; aceite o resultado ou teste outra ação."
              />
              <Tip icon="✨" title="IA: sugestão de título"
                body="Após 30 caracteres, aparece um botão ao lado do título. Ele sugere um título de 3 a 8 palavras com base no conteúdo e no título que você começou a escrever."
              />
              <Tip icon="✨" title="IA: sugestão de etiquetas"
                body="Depois de 30 caracteres, o botão de etiquetas com IA propõe etiquetas com palavras separadas por hífens, sem repetir as que já existem na nota. Aceite ou dispense cada uma."
              />
              <Tip icon="✨" title="IA: resumo da nota"
                body="Clique em Resumir no painel direito para gerar um resumo em tópicos. Use o botão de atualizar para gerar novamente."
              />
            </Section>

            {/* WIKILINKS */}
            <Section id="wikilinks" title="⬡ Vínculos e referências">
              <Tip icon="⬡" title="Criar um vínculo entre notas"
                body={<>Digite <Kbd>[[</Kbd> e comece a escrever o título de uma nota. Selecione um resultado ou digite um título novo e pressione Enter para criar a nota já vinculada.</>}
              />
              <Tip icon="↩️" title="Painel de referências"
                body="O painel direito lista as outras notas que apontam para a nota atual pela sintaxe com colchetes duplos. A lista é atualizada automaticamente."
              />
              <Tip icon="ℹ️" title="Só você cria os vínculos"
                body={<>Digitar palavras que correspondam ao título de outra nota <strong>não</strong> cria um vínculo. Use <Kbd>[[</Kbd> ou o painel de vínculos para escolher o que conectar.</>}
              />
              <Tip icon="🔗" title="Vínculos com outros tipos de item"
                body="No painel direito da nota, vincule a nota a uma pessoa, tarefa ou favorito. Esses vínculos também aparecem como linhas no grafo."
              />
            </Section>

            {/* PEOPLE */}
            <Section id="people" title="👥 Pessoas e conversas individuais">
              <Tip icon="👤" title="Dados de contato"
                body="O cartão da pessoa guarda nome, cargo, empresa, e-mail, telefone e etiquetas. Clique no ícone de edição para alterar os dados."
              />
              <Tip icon="📋" title="Perfil da pessoa"
                body="Clique no nome para ver o perfil completo e as notas individuais e tarefas vinculadas a essa pessoa."
              />
              <Tip icon="📝" title="Notas de conversas individuais"
                body="No perfil, registre reuniões, decisões e contexto na seção de notas individuais. A nota fica vinculada à pessoa automaticamente."
              />
              <Tip icon="🔗" title="Vincular uma nota existente a uma pessoa"
                body={<>No painel direito da nota, use a opção de vincular item para escolher a pessoa. Você também pode usar <Kbd>[[</Kbd> para criar o vínculo pelo nome.</>}
              />
              <Tip icon="🏷️" title="Etiquetas de pessoas"
                body="Use etiquetas como Gestor, Cliente ou Mentor para agrupar contatos. Busque e filtre todos os tipos de item na página Etiquetas."
              />
            </Section>

            {/* BOOKMARKS */}
            <Section id="bookmarks" title="🔖 Favoritos">
              <Tip icon="⚡" title="Salvar rapidamente"
                body="Cole uma URL no campo no topo de Favoritos e pressione Enter. Título, descrição, ícone, domínio e tempo estimado de leitura são preenchidos automaticamente."
              />
              <Tip icon="🖱️" title="Arrastar e soltar"
                body="Arraste um vínculo ou uma URL da barra de endereços para a página Favoritos para salvá-lo."
              />
              <Tip icon="📥" title="Importação em lote do navegador"
                body="Exporte os favoritos do Chrome, Firefox ou Edge como HTML e use Importar na página Favoritos. Escolha as pastas na prévia. Duplicatas são ignoradas."
              />
              <Tip icon="🗂️" title="Visualização por coleções"
                body="Alterne para Coleções para ver os favoritos agrupados por etiqueta."
              />
              <Tip icon="✔️" title="Selecionar e excluir vários itens"
                body="Ative a seleção em lote pelo ícone de caixa de seleção na barra de ferramentas. Selecione os favoritos e exclua todos em uma ação."
              />
              <Tip icon="🕐" title="Visitados recentemente"
                body="O topo da página mostra os seis últimos favoritos visitados e quando você os abriu."
              />
              <Tip icon="🏷️" title="Gerenciar etiquetas"
                body="Abra Gerenciar etiquetas para renomear ou excluir uma etiqueta em todos os favoritos. Ordene por uso, nome ou último salvamento."
              />
              <Tip icon="✨" title="IA: resumo do favorito"
                body="Com a IA configurada, clique em ✨ no cartão de um favorito para gerar um resumo em tópicos. Clique novamente para recolher ou use o botão de atualizar."
              />
              <Tip icon="🏷️" title="IA: sugestões de etiquetas para favoritos"
                body="O painel reúne notas e favoritos sem etiqueta. Gere as sugestões, revise cada item e aplique as etiquetas selecionadas de uma vez."
              />
            </Section>

            {/* TASKS */}
            <Section id="tasks" title="✅ Tarefas">
              <Tip icon="📋" title="Quadro e lista"
                body="Use o seletor no canto superior da página Tarefas para alternar entre a lista e o quadro Kanban: A fazer, Em andamento e Concluída."
              />
              <Tip icon="🎯" title="Níveis de prioridade"
                body="As prioridades são baixa (azul), média (amarela) e alta (vermelha). Tarefas atrasadas de alta prioridade ficam em destaque no painel."
              />
              <Tip icon="📅" title="Prazos e alertas de atraso"
                body="Defina a data e a hora de uma tarefa. Atrasos ficam em vermelho na lista, aparecem no alerta do painel e podem acionar notificações do navegador."
              />
              <Tip icon="🏷️" title="Etiquetas de tarefas"
                body="Use etiquetas para agrupar tarefas por tema ou projeto. Você pode encontrá-las junto com outros itens na página Etiquetas."
              />
              <Tip icon="➕" title="Crie tarefas pelo quadro"
                body="Cada coluna tem um botão Adicionar tarefa que já preenche o status correspondente."
              />
              <Tip icon="🔔" title="Lembretes de tarefas"
                body="O navegador avisa quando uma tarefa está perto do prazo ou atrasada. Se dispensar o lembrete, ele só volta se o prazo mudar."
              />
            </Section>

            {/* GRAPH */}
            <Section id="graph" title="🌐 Grafo do conhecimento">
              <Tip icon="🎨" title="Cores dos nós"
                body="Cada tipo de item tem uma cor: notas, pessoas, favoritos e tarefas. A cor permite distinguir os tipos à primeira vista."
              />
              <Tip icon="🔭" title="Filtrar por tipo"
                body="No topo da página, filtre por Notas, Pessoas, Favoritos ou Tarefas para facilitar a leitura de grafos densos."
              />
              <Tip icon="🖱️" title="Navegar no grafo"
                body="Role para ajustar o zoom e arraste o fundo para deslocar a visualização. Clique em um nó para ver o título, as etiquetas e os vínculos. Clique duas vezes para abrir o item."
              />
              <Tip icon="🔗" title="Criar vínculos no grafo"
                body="Passe o ponteiro sobre um nó e arraste sua alça até outro nó. O vínculo é salvo na hora e aparece nos painéis dos dois itens."
              />
              <Tip icon="❌" title="Excluir vínculos"
                body="Clique no × de uma linha para remover o vínculo do grafo e dos painéis dos dois itens."
              />
              <Tip icon="🗺️" title="Minimapa e organização dos nós"
                body="O minimapa no canto inferior ajuda na navegação. A posição dos nós é salva. Use Redefinir layout para reorganizar os nós em uma grade."
              />
              <Tip icon="✨" title="IA: análise do grafo"
                body="Com a IA configurada, abra a análise para encontrar vínculos ausentes entre notas semelhantes, agrupamentos de notas sem conexão e pares com muitos vizinhos em comum. Clique em um resultado para abrir a nota."
              />
            </Section>

            {/* AI */}
            <Section id="ai" title="✨ Recursos de IA">
              <Tip icon="⚙️" title="Configurar a IA"
                body={<>Clique no <strong>indicador de IA</strong> no canto superior direito ou pressione <Keys keys={['Ctrl', 'Shift', ',']} />. Escolha Ollama (local), OpenAI, Anthropic, Google Gemini ou Groq, informe a chave e selecione um modelo. Você pode adicionar um modelo de vetores para busca semântica. A chave fica no navegador e acompanha apenas a solicitação HTTPS ao provedor; não é salva pelo aplicativo.</>}
              />
              <Tip icon="🔑" title="Conectar ferramentas de IA (servidor MCP)"
                body={<>Abra <strong>Configurações de IA</strong> e selecione <strong>Conectar ferramentas de IA (servidor MCP)</strong>. Codex, Claude Code, Claude Desktop, Cursor e outros clientes MCP podem ler suas notas, favoritos, cadernos, etiquetas, tarefas, pessoas, vínculos e reuniões. Crie um token com nome e validade, copie-o e cole a configuração pronta. Tokens são <strong>somente leitura</strong>. O aplicativo guarda só uma impressão digital e mostra quais ferramentas foram usadas e quando. Você pode revogar o token a qualquer momento. A busca usa as palavras informadas; a busca semântica não está disponível externamente. Se hospedar o aplicativo, execute <code>supabase/migrations/012_mcp.sql</code> antes (veja docs/MCP.md).</>}
              />
              <Tip icon="💡" title="O que pedir à ferramenta de IA"
                body={<>Na primeira pergunta, indique <strong>&ldquo;use dotstell&rdquo;</strong> para selecionar a integração. Por exemplo: &ldquo;Liste minhas cinco notas mais recentes&rdquo;, &ldquo;Resuma a última reunião em três tópicos&rdquo; ou &ldquo;Quais tarefas estão abertas e quando vencem?&rdquo;. A busca usa os termos informados, e as reuniões são notas marcadas automaticamente com <code>meeting</code>.</>}
              />
              <Tip icon="🔌" title="Ollama no navegador: agente local"
                body={<>Ao usar <strong>Ollama</strong> em <strong>dotstell.app</strong>, o navegador bloqueia o acesso direto ao localhost. O <strong>Dotstell Local AI Agent</strong> é um proxy Node.js que encaminha as solicitações ao Ollama local. Com o Ollama em execução, rode <code style={{ fontSize: 11, backgroundColor: 'rgba(0,0,0,0.15)', padding: '1px 5px', borderRadius: 3 }}>npx @dotstell/agent</code>, sem instalação. Quando detectar o agente, as configurações mostram <strong>&ldquo;Agente local em execução&rdquo;</strong>. Se o aplicativo já roda em localhost:3000, você não precisa do agente.</>}
              />
              <Tip icon="💬" title="Conversa com IA"
                body={<>Abra a conversa na barra de ferramentas da nota. <strong>Esta nota</strong> usa só a nota atual. <strong>Todo o conhecimento</strong> busca em notas, tarefas e favoritos. Desative RAG para respostas diretas do modelo. Novos itens entram no índice ao salvar; use <strong>Criar índice de busca</strong> para processar os que já existem. <em>Se usar Ollama:</em> deixe o agente local em execução ao salvar ou reconstrua o índice depois.</>}
              />
              <Tip icon="👤" title="Resumo sobre uma pessoa"
                body="Na aba Pessoas da conversa com IA, digite um nome. A IA busca menções em notas e favoritos e resume o papel da pessoa, os assuntos principais e a última menção."
              />
              <Tip icon="🖊️" title="Assistência no editor"
                body="Selecione um trecho para abrir o botão de IA. Corrija a gramática, reescreva, expanda, encurte, organize em tópicos, extraia tarefas ou peça uma explicação. A resposta aparece conforme é gerada. Aceite-a para substituir a seleção ou volte para escolher outra ação."
              />
              <Tip icon="🏷️" title="Sugestões de título e etiquetas"
                body="Após 30 caracteres, aparecem dois botões de IA: um sugere um título de 3 a 8 palavras; o outro propõe etiquetas com palavras separadas por hífens, sem repetir as já aplicadas."
              />
              <Tip icon="📋" title="Resumos"
                body={<>Gere resumos em três lugares: <strong>Notas</strong>, pelo painel direito; <strong>Favoritos</strong>, pelo botão ✨ do cartão; e <strong>Cadernos</strong>, pelo menu do botão direito. Todos vêm em tópicos e podem ser gerados de novo.</>}
              />
              <Tip icon="🌅" title="Resumo com IA"
                body="No painel, selecione Hoje ou Esta semana e clique em Gerar. O resumo reúne notas, tarefas abertas e favoritos, seguido de ações prioritárias. A extensão acompanha o volume de atividade."
              />
              <Tip icon="🔎" title="Itens relacionados (busca semântica)"
                body="O painel direito encontra notas e tarefas com sentidos próximos, mesmo sem palavras em comum. Configure um provedor de vetores em Configurações de IA e use Criar índice de busca para incluir o conteúdo existente."
              />
              <Tip icon="🌐" title="Análise do grafo"
                body="O botão de IA do Grafo encontra notas parecidas sem vínculo, agrupa notas isoladas por assunto e identifica pares que compartilham muitos vizinhos sem estarem conectados."
              />
              <Tip icon="✨" title="Assistência de IA — Ctrl+Espaço"
                body={<>No editor, pressione <Keys keys={['Ctrl', 'Espaço']} />. <strong>Com texto selecionado</strong>, escolha uma ação no painel flutuante. Clique em <em>Substituir</em> para trocar o trecho ou em <em>Inserir</em> para adicionar a resposta depois dele. <strong>Sem seleção</strong>, a IA continua a partir do texto antes do cursor. Você também pode usar o botão <strong>✨ Assistência de IA</strong> acima da seleção.</>}
              />
              <Tip icon="✍️" title="Assistente de escrita com IA"
                body={<>Use <strong>Escrever com IA</strong> na barra da nota. Em uma <strong>nota vazia</strong>, escolha um dos oito modelos ou descreva o que quer escrever. Em uma <strong>nota com conteúdo</strong>, escolha uma revisão, como melhorar o inglês do texto, tornar mais formal, encurtar, expandir ou reescrever. Você pode <em>acrescentar</em> ou <em>substituir</em> o conteúdo. Os atalhos do editor também iniciam modelos sem abrir o painel.</>}
              />
              <Tip icon="🔒" title="Privacidade"
                body="As chaves de API ficam no armazenamento local do navegador. A cada solicitação, o servidor repassa a chave ao provedor por HTTPS, sem salvá-la nem registrá-la em logs. Com Ollama, o processamento fica no seu dispositivo."
              />
            </Section>

            {/* TAGS */}
            {/* MEETINGS & VOICE */}
            <Section id="meetings" title="🎙️ Reuniões e voz">
              <Tip icon="📝" title="Assistente de reunião"
                body="Abra uma nota e selecione Reunião na barra de ferramentas. Cole uma transcrição ou escolha um arquivo e gere o resumo. Revise os pontos principais, decisões, próximas ações e questões em aberto antes de inseri-los. Você precisa configurar um provedor de IA."
              />
              <Tip icon="📄" title="Transcrições do Zoom, Teams e Meet"
                body="Selecione um arquivo .vtt, .srt ou .txt de até 2 MB. O assistente reconhece transcrições e registros compatíveis do Zoom, Microsoft Teams e Google Meet e usa os nomes identificados como participantes. Reuniões longas são processadas em partes; você pode acompanhar ou cancelar."
              />
              <Tip icon="✅" title="Transforme ações em tarefas"
                body="Marque as ações e clique em Criar tarefas. Um responsável que corresponda a um contato é vinculado à tarefa. Datas como 2026-10-30 viram prazos; expressões como sexta-feira ficam na descrição. Ao salvar a nota, as tarefas são vinculadas a ela."
              />
              <Tip icon="🎤" title="Ditado"
                body="Selecione Ditar e fale. O texto aparece no cursor e fica realçado até ser confirmado. Arraste a barra pela alça ou use as setas. Nas opções, escolha o idioma do conteúdo e o serviço: Rápido usa o reconhecimento do navegador; Alta precisão separa o áudio nas pausas e o envia ao provedor escolhido usando sua chave. No modo rápido com ditado em inglês, você pode dizer “comma”, “question mark” ou “new line” para inserir pontuação ou quebras de linha. No primeiro uso, o aplicativo informa para onde o áudio vai."
              />
              <Tip icon="⏺️" title="Gravar uma reunião"
                body="No assistente de reunião, clique em Iniciar gravação. A transcrição preenche conforme o microfone é gravado em partes. Para reuniões online, escolha a aba do navegador e permita compartilhar seu áudio. Use uma chave da OpenAI, Groq ou Gemini; se a IA atual não transcrever, informe uma chave separada. Groq e Google AI Studio oferecem opções gratuitas com limites. O áudio vai do navegador ao provedor; o aplicativo não recebe nem guarda a gravação. Informe os participantes antes de gravar."
              />
              <Tip icon="🔌" title="Escolher um provedor de IA"
                body="OpenAI, Anthropic, Gemini, Groq e Ollama geram resumos. Modelos maiores costumam identificar mais compromissos e seguir melhor os responsáveis e prazos. Modelos locais menores podem demorar mais e deixar ações de fora. Com Ollama no site hospedado, execute o agente local para manter o resumo no seu computador."
              />
              <Tip icon="🛡️" title="Privacidade"
                body="A transcrição passa pelo servidor até o provedor de IA escolhido e não é armazenada. Com Ollama, fica no seu computador. O resumo aparece como texto, e as tarefas só são criadas após sua confirmação."
              />
            </Section>

            <Section id="tags" title="🏷️ Etiquetas">
              <Tip icon="🗂️" title="Navegar por etiquetas"
                body={<>A página <Link href="/tags" style={{ color: 'var(--primary)', textDecoration: 'underline', textUnderlineOffset: 2 }}>Etiquetas</Link> lista as etiquetas por quantidade de itens. Selecione uma para ver todas as notas, pessoas, tarefas e favoritos que a usam.</>}
              />
              <Tip icon="🔍" title="Buscar dentro de uma etiqueta"
                body="Selecione uma etiqueta e use o campo de busca à direita para filtrar a lista. Clique em um item para abri-lo."
              />
              <Tip icon="🏷️" title="As mesmas etiquetas em todo o conteúdo"
                body="Uma etiqueta, como Metas do terceiro trimestre, pode aparecer em notas, pessoas, favoritos e tarefas. A página Etiquetas reúne todos os itens que a usam."
              />
            </Section>

            {/* SEARCH */}
            <Section id="search" title="🔍 Busca e paleta de comandos">
              <Tip icon="⌨️" title="Paleta de comandos — Ctrl+K"
                body={<>Pressione <Keys keys={['Ctrl', 'K']} /> (ou <Keys keys={['Cmd', 'K']} /> no Mac) em qualquer tela. A paleta mostra atalhos quando está vazia. Digite pelo menos dois caracteres para buscar em todos os tipos de conteúdo.</>}
              />
              <Tip icon="⚡" title="Navegação com a tecla G"
                body={
                  <span style={{ display: 'flex', flexDirection: 'column', gap: 6 }}>
                    <span>Pressione <Kbd>G</Kbd> fora de um campo de texto e depois pressione uma segunda tecla para abrir uma das oito seções. Um aviso no canto inferior direito confirma a primeira tecla.</span>
                    <span style={{ display: 'flex', flexWrap: 'wrap', gap: 6, marginTop: 2 }}>
                      <Tag>G D — Painel</Tag>
                      <Tag>G N — Notas</Tag>
                      <Tag>G P — Pessoas</Tag>
                      <Tag>G B — Favoritos</Tag>
                      <Tag>G T — Tarefas</Tag>
                      <Tag>G G — Grafo</Tag>
                      <Tag>G A — Etiquetas</Tag>
                      <Tag>G H — Ajuda</Tag>
                    </span>
                  </span>
                }
              />
              <Tip icon="🔍" title="Busca universal"
                body={<>A página <Link href="/search" style={{ color: 'var(--primary)', textDecoration: 'underline', textUnderlineOffset: 2 }}>Busca</Link>, acessível pela barra lateral, procura em todos os tipos de conteúdo. O ícone de cada resultado indica seu tipo.</>}
              />
            </Section>

            {/* IMPORT & EXPORT */}
            <Section id="import-export" title="📦 Importação e exportação">
              <Tip icon="📤" title="Exportar tudo"
                body="Em Importação e exportação, selecione Exportar tudo para baixar um ZIP com notas em Markdown, cadernos como pastas, pessoas, tarefas, favoritos e um backup JSON. O arquivo é montado no navegador e não inclui a lixeira."
              />
              <Tip icon="📥" title="Importar notas"
                body="Solte um ZIP, arquivos ou uma pasta no cartão de importação, ou use os botões de seleção. São aceitos arquivos Markdown do Obsidian, Notion, Bear, Joplin, Logseq e as exportações do próprio aplicativo. Pastas viram cadernos; etiquetas, datas, tarefas, tabelas, imagens e vínculos são preservados."
              />
              <Tip icon="🐘" title="Evernote"
                body="No Evernote, use a opção de exportar notas e escolha ENEX. Selecione o arquivo .enex; ele vira um caderno com o nome do arquivo. A importação preserva formatação, listas, tabelas, imagens, etiquetas e datas. PDFs e outros anexos não importados aparecem na prévia."
              />
              <Tip icon="🗒️" title="Google Keep"
                body="Acesse takeout.google.com, selecione só o Keep e baixe o ZIP. As notas vão para um caderno Google Keep com listas, etiquetas, estado de fixação e datas. A lixeira é ignorada."
              />
              <Tip icon="👥" title="Contatos"
                body="Selecione um .vcf ou um CSV do Google ou Outlook. A importação inclui nome, cargo, empresa, um e-mail e um telefone. Endereços, datas de aniversário, anotações e fotos são ignorados, assim como contatos já existentes."
              />
              <Tip icon="🔍" title="Prévia e desfazer"
                body="Nada é salvo antes de você clicar em Importar. A prévia indica o que será criado e o que ficará de fora. Desfazer importação move as notas importadas para a lixeira e remove as pessoas adicionadas."
              />
              <Tip icon="🛡️" title="Arquivos não aceitos"
                body="Executáveis, scripts, imagens inválidas, SVGs com scripts, ZIPs aninhados e arquivos danificados são recusados e listados na prévia. Scripts e vínculos perigosos não são executados na nota importada."
              />
              <Tip icon="🗂️" title="Por que o navegador pede acesso à pasta?"
                body="Ao escolher uma pasta, o navegador pede confirmação. Os arquivos são lidos no dispositivo; apenas as notas processadas são salvas. Soltar a pasta ou escolher um ZIP não exibe esse aviso."
              />
            </Section>

            {/* SHORTCUTS */}
            <Section id="shortcuts" title="⌨️ Atalhos de teclado">
              {[
                { category: 'Global', rows: [
                  { keys: ['Ctrl', 'K'],   desc: 'Abrir a paleta de comandos ou a busca universal' },
                  { keys: ['Ctrl', 'N'],   desc: 'Criar uma nota no editor. Se o navegador interceptar o atalho, use Alt+N.' },
                  { keys: ['Alt', 'N'],    desc: 'Criar uma nota sem conflito com o atalho do navegador' },
                  { keys: ['G', 'D'],      desc: 'Ir para o painel' },
                  { keys: ['G', 'N'],      desc: 'Ir para Notas' },
                  { keys: ['G', 'P'],      desc: 'Ir para Pessoas' },
                  { keys: ['G', 'B'],      desc: 'Ir para Favoritos' },
                  { keys: ['G', 'T'],      desc: 'Ir para Tarefas' },
                  { keys: ['G', 'G'],      desc: 'Ir para o Grafo' },
                  { keys: ['G', 'A'],      desc: 'Ir para Etiquetas' },
                  { keys: ['G', 'H'],      desc: 'Ir para Ajuda' },
                ]},
                { category: 'Editor de notas', rows: [
                  { keys: ['F'],                   desc: 'Alternar o modo foco (fora do campo de edição)' },
                  { keys: ['Ctrl', 'Espaço'],       desc: 'Assistência de IA: reescrever, expandir ou continuar escrevendo' },
                  { keys: ['Ctrl', 'Shift', ','],  desc: 'Abrir as configurações de IA' },
                  { keys: ['/'],                   desc: 'Abrir os comandos de barra' },
                  { keys: ['[['],                  desc: 'Inserir vínculo entre notas' },
                  { keys: ['Ctrl', 'B'],           desc: 'Negrito' },
                  { keys: ['Ctrl', 'I'],           desc: 'Itálico' },
                  { keys: ['Ctrl', 'U'],           desc: 'Sublinhado' },
                  { keys: ['Ctrl', 'Shift', 'X'],  desc: 'Tachado' },
                  { keys: ['Ctrl', '`'],           desc: 'Código em linha' },
                  { keys: ['Ctrl', 'Z'],           desc: 'Desfazer' },
                  { keys: ['Ctrl', 'Shift', 'Z'],  desc: 'Refazer' },
                ]},
                { category: 'Navegação', rows: [
                  { keys: ['↑ / ↓'],              desc: 'Navegar na paleta de comandos, nos comandos de barra e no seletor de vínculos' },
                  { keys: ['Enter'],               desc: 'Selecionar o item em destaque' },
                  { keys: ['Esc'],                 desc: 'Fechar o menu, a paleta ou a caixa de diálogo' },
                ]},
              ].map(({ category, rows }) => (
                <div key={category} style={{ marginBottom: 20 }}>
                  <div style={{ fontSize: 12, fontWeight: 600, color: 'var(--muted-foreground)', letterSpacing: '0.05em', textTransform: 'uppercase', marginBottom: 8 }}>{category}</div>
                  <table style={{ width: '100%', borderCollapse: 'collapse', fontSize: 13 }}>
                    <tbody>
                      {rows.map(({ keys, desc }) => (
                        <tr key={desc} style={{ borderBottom: '1px solid color-mix(in srgb, var(--border) 50%, transparent)' }}>
                          <td style={{ padding: '9px 0', whiteSpace: 'nowrap', width: 200 }}>
                            <Keys keys={keys} />
                          </td>
                          <td style={{ padding: '9px 0 9px 12px', color: 'var(--muted-foreground)' }}>{desc}</td>
                        </tr>
                      ))}
                    </tbody>
                  </table>
                </div>
              ))}
            </Section>

            {/* WHAT'S NEW */}
            <Section id="whats-new" title="✨ Histórico de versões">

              {/* v0.9.2 */}
              <div style={{ marginBottom: 32 }}>
                <div style={{ display: 'flex', alignItems: 'center', gap: 10, marginBottom: 14 }}>
                  <span style={{ fontSize: 12, fontWeight: 700, color: 'var(--primary)', background: 'color-mix(in srgb, var(--primary) 10%, transparent)', border: '1px solid color-mix(in srgb, var(--primary) 25%, transparent)', padding: '3px 10px', borderRadius: 99 }}>v0.9.2</span>
                  <span style={{ fontSize: 12, fontWeight: 600, color: '#10b981', background: 'rgba(16,185,129,0.08)', border: '1px solid rgba(16,185,129,0.2)', padding: '2px 8px', borderRadius: 99 }}>Mais recente</span>
                  <span style={{ fontSize: 12, color: 'var(--muted-foreground)' }}>Out. de 2026</span>
                </div>
                <Tip icon="🧠" title="IA local com modelos de raciocínio"
                  body="Qwen 3.5, Gemma 4 e outros modelos de raciocínio funcionam no Ollama. O raciocínio fica desligado por padrão para respostas mais rápidas. gemma4:e4b e qwen3.5:4b são sugeridos primeiro e rodam em uma GPU de 8 GB."
                />
                <Tip icon="💭" title="Permita que o modelo raciocine"
                  body="Com Ollama selecionado nas configurações, ative o raciocínio para perguntas difíceis. O recurso vem desligado porque as respostas podem demorar de duas a oito vezes mais."
                />
                <Tip icon="📄" title="Notas mais longas na IA local"
                  body="A janela de contexto maior reduz o corte no início de notas longas na conversa com IA e no assistente de escrita."
                />
              </div>

              {/* v0.9.1 */}
              <div style={{ marginBottom: 32 }}>
                <div style={{ display: 'flex', alignItems: 'center', gap: 10, marginBottom: 14 }}>
                  <span style={{ fontSize: 12, fontWeight: 700, color: 'var(--primary)', background: 'color-mix(in srgb, var(--primary) 10%, transparent)', border: '1px solid color-mix(in srgb, var(--primary) 25%, transparent)', padding: '3px 10px', borderRadius: 99 }}>v0.9.1</span>
                  <span style={{ fontSize: 12, color: 'var(--muted-foreground)' }}>Out. de 2026</span>
                </div>
                <Tip icon="🎤" title="Ditado de alta precisão"
                  body="Escolha o segundo serviço nas opções do ditado. Ele separa o áudio nas pausas e usa sua chave da OpenAI, Groq ou Gemini para transcrever com pontuação e maiúsculas. Funciona mesmo sem reconhecimento de voz no navegador."
                />
                <Tip icon="📱" title="Ditado no celular"
                  body="Arraste a barra de uma linha para onde preferir. O texto em revisão fica realçado e visível. A atualização também corrigiu palavras duplicadas ou ausentes em alguns aparelhos Android."
                />
                <Tip icon="✍️" title="Pontuação por voz e maiúsculas"
                  body="No ditado em inglês, diga “comma”, “question mark”, “exclamation mark”, “full stop”, “new line” ou “new paragraph”. As frases começam com maiúsculas. Você pode desligar a pontuação por voz nas opções."
                />
              </div>

              {/* v0.9.0 */}
              <div style={{ marginBottom: 32 }}>
                <div style={{ display: 'flex', alignItems: 'center', gap: 10, marginBottom: 14 }}>
                  <span style={{ fontSize: 12, fontWeight: 700, color: 'var(--primary)', background: 'color-mix(in srgb, var(--primary) 10%, transparent)', border: '1px solid color-mix(in srgb, var(--primary) 25%, transparent)', padding: '3px 10px', borderRadius: 99 }}>v0.9.0</span>
                  <span style={{ fontSize: 12, color: 'var(--muted-foreground)' }}>Out. de 2026</span>
                </div>
                <Tip icon="🔑" title="Conectar ferramentas de IA (servidor MCP)"
                  body="Clientes como Codex, Claude Code, Claude Desktop e Cursor podem ler seus itens por meio de um token. Crie-o nas configurações de IA. Ele é somente leitura, tem validade, mostra o histórico de uso e pode ser revogado."
                />
                <Tip icon="📝" title="Etiqueta de reuniões"
                  body="Ao inserir um resumo pelo assistente, a nota recebe a etiqueta meeting para que ferramentas de IA possam listar reuniões."
                />
              </div>

              {/* v0.8.0 */}
              <div style={{ marginBottom: 32 }}>
                <div style={{ display: 'flex', alignItems: 'center', gap: 10, marginBottom: 14 }}>
                  <span style={{ fontSize: 12, fontWeight: 700, color: 'var(--primary)', background: 'color-mix(in srgb, var(--primary) 10%, transparent)', border: '1px solid color-mix(in srgb, var(--primary) 25%, transparent)', padding: '3px 10px', borderRadius: 99 }}>v0.8.0</span>
                  <span style={{ fontSize: 12, color: 'var(--muted-foreground)' }}>Out. de 2026</span>
                </div>
                <Tip icon="📝" title="Assistente de reunião"
                  body="Na barra da nota, selecione Reunião, cole a transcrição ou escolha um arquivo do Zoom, Teams ou Meet. Gere resumo, decisões e ações. As ações podem virar tarefas vinculadas às pessoas e à nota."
                />
                <Tip icon="🎤" title="Ditado"
                  body="Fale para inserir texto no cursor em 12 idiomas com o reconhecimento do navegador. O primeiro uso informa para onde o áudio é enviado."
                />
                <Tip icon="⏺️" title="Gravação de reunião"
                  body="Grave o microfone ou o áudio de uma aba e acompanhe a transcrição. Sua chave da OpenAI, Groq ou Gemini é usada pelo navegador; o aplicativo não recebe nem guarda o áudio."
                />
                <Tip icon="🛠️" title="Correções"
                  body="Enter voltou a funcionar no editor. A conversa com IA encontra notas no modo Todo o conhecimento com vetores do Ollama no site hospedado. O assistente de reunião e o de escrita também funcionam nesse cenário."
                />
              </div>

              {/* v0.7.1 */}
              <div style={{ marginBottom: 32 }}>
                <div style={{ display: 'flex', alignItems: 'center', gap: 10, marginBottom: 14 }}>
                  <span style={{ fontSize: 12, fontWeight: 700, color: 'var(--primary)', background: 'color-mix(in srgb, var(--primary) 10%, transparent)', border: '1px solid color-mix(in srgb, var(--primary) 25%, transparent)', padding: '3px 10px', borderRadius: 99 }}>v0.7.1</span>
                  <span style={{ fontSize: 12, color: 'var(--muted-foreground)' }}>Out. de 2026</span>
                </div>
                <Tip icon="🛡️" title="Reforços de segurança"
                  body="As versões em Markdown e de impressão preservam só elementos permitidos. As prévias de favoritos recusam endereços privados e internos; o agente de IA local responde apenas a origens permitidas. As dependências foram atualizadas."
                />
                <Tip icon="🗂️" title="Preservação dos seus dados"
                  body="Excluir uma nota definitivamente não exclui as subnotas usadas em outros lugares. Uma nota não pode ser movida para dentro de si mesma. Salvar vínculos preserva os existentes e renomear um caderno mantém suas notas."
                />
                <Tip icon="♿" title="Melhorias de leitura e acessibilidade"
                  body="O texto secundário atende ao contraste de 4,5:1 nos 14 temas, botões com ícones têm nomes para leitores de tela e vínculos no meio do texto são sublinhados."
                />
                <Tip icon="🔧" title="Importação e exportação mais robustas"
                  body="A exportação continua se encontrar uma imagem danificada. A importação aceita arquivos maiores de contatos e notas longas do Google Keep. O aviso na prévia se chama Verificações de segurança."
                />
              </div>

              {/* v0.7.0 */}
              <div style={{ marginBottom: 32 }}>
                <div style={{ display: 'flex', alignItems: 'center', gap: 10, marginBottom: 14 }}>
                  <span style={{ fontSize: 12, fontWeight: 700, color: 'var(--primary)', background: 'color-mix(in srgb, var(--primary) 10%, transparent)', border: '1px solid color-mix(in srgb, var(--primary) 25%, transparent)', padding: '3px 10px', borderRadius: 99 }}>v0.7.0</span>
                  <span style={{ fontSize: 12, color: 'var(--muted-foreground)' }}>Out. de 2026</span>
                </div>
                <Tip icon="📦" title="Importação e exportação"
                  body="A página na barra lateral exporta Markdown, CSV e backup JSON em um ZIP. Importe Markdown de outros editores, Evernote, Google Keep e contatos, com prévia e opção de desfazer."
                />
                <Tip icon="🖱️" title="Importe arrastando arquivos"
                  body="Solte um ZIP, arquivos ou uma pasta. Em telas largas, os cartões de importação e exportação ficam lado a lado; em telas menores, ficam empilhados."
                />
                <Tip icon="🛡️" title="Segurança dos arquivos"
                  body="A importação recusa executáveis, imagens inválidas, SVGs com scripts e arquivos danificados. Scripts em notas ficam inativos, e a exportação não repassa fórmulas de planilha nem vínculos perigosos."
                />
                <Tip icon="📱" title="Ajustes para tablets e celulares"
                  body="O menu de tablet pode ser expandido, os seletores não o encobrem e a navegação inferior se esconde ao digitar. O editor fica mais estável com o teclado do Android e os alvos de toque são maiores."
                />
              </div>

              {/* v0.6.0 */}
              <div style={{ marginBottom: 32 }}>
                <div style={{ display: 'flex', alignItems: 'center', gap: 10, marginBottom: 14 }}>
                  <span style={{ fontSize: 12, fontWeight: 700, color: 'var(--primary)', background: 'color-mix(in srgb, var(--primary) 10%, transparent)', border: '1px solid color-mix(in srgb, var(--primary) 25%, transparent)', padding: '3px 10px', borderRadius: 99 }}>v0.6.0</span>
                  <span style={{ fontSize: 12, color: 'var(--muted-foreground)' }}>Set. de 2026</span>
                </div>
                <Tip icon="🌅" title="Resumo com IA"
                  body="Escolha Hoje ou Esta semana para encontrar relações e prioridades em suas notas, tarefas abertas e favoritos."
                />
                <Tip icon="📊" title="Indicadores de organização do conhecimento"
                  body="O painel mostra volume de registros, comparação semanal, assuntos distintos e porcentagem de notas com etiquetas. Toque ou passe o ponteiro para ver a explicação. A sequência de atividade aparece após dois dias seguidos."
                />
                <Tip icon="🧹" title="Itens para revisar"
                  body="O painel sinaliza notas sem edição há 30 dias, favoritos salvos há 90 dias e ainda não revisitados, e notas vazias. Clique em um item para abri-lo."
                />
                <Tip icon="🏷️" title="Sugestões de etiquetas no painel"
                  body="Gere sugestões em lote para notas e favoritos sem etiqueta. A IA usa suas etiquetas atuais. Revise por item e aplique as selecionadas. Funciona com provedores remotos e com Ollama."
                />
                <Tip icon="🔗" title="Conexões entre notas no painel"
                  body="O aplicativo mostra pares de notas por palavras em comum nos títulos e nas etiquetas, sem IA. O painel aparece ao encontrar pelo menos duas conexões."
                />
                <Tip icon="⚡" title="Conexões para explorar"
                  body="O painel usa busca semântica para mostrar notas, tarefas e favoritos relacionados à nota editada mais recentemente. Toque em ⓘ para saber como funciona."
                />
                <Tip icon="🛡️" title="Correção do erro na primeira abertura"
                  body="O aplicativo passou a lidar com falhas na verificação inicial da sessão sem derrubar a página ao abrir pela primeira vez ou após inatividade."
                />
                <Tip icon="🔧" title="Mais confiabilidade na IA"
                  body="Notas relacionadas mostram quando a busca falha. Resumos incluem todos os itens do caderno e sugestões de vínculos verificam todos os títulos. A conversa com IA não deixa uma mensagem vazia após falha de conexão."
                />
              </div>

              {/* v0.5.1 */}
              <div style={{ marginBottom: 32 }}>
                <div style={{ display: 'flex', alignItems: 'center', gap: 10, marginBottom: 14 }}>
                  <span style={{ fontSize: 12, fontWeight: 700, color: 'var(--primary)', background: 'color-mix(in srgb, var(--primary) 10%, transparent)', border: '1px solid color-mix(in srgb, var(--primary) 25%, transparent)', padding: '3px 10px', borderRadius: 99 }}>v0.5.1</span>
                  <span style={{ fontSize: 12, color: 'var(--muted-foreground)' }}>Ago. de 2026</span>
                </div>
                <Tip icon="🧠" title="Tarefas na conversa com IA e na busca semântica"
                  body="Tarefas passam a entrar no contexto da conversa com IA, na busca semântica e nos itens relacionados. O índice reúne notas, favoritos e tarefas. Novos itens entram automaticamente; trocar de provedor de vetores na nuvem recria o índice."
                />
              </div>

              {/* v0.5.0 */}
              <div style={{ marginBottom: 32 }}>
                <div style={{ display: 'flex', alignItems: 'center', gap: 10, marginBottom: 14 }}>
                  <span style={{ fontSize: 12, fontWeight: 700, color: 'var(--primary)', background: 'color-mix(in srgb, var(--primary) 10%, transparent)', border: '1px solid color-mix(in srgb, var(--primary) 25%, transparent)', padding: '3px 10px', borderRadius: 99 }}>v0.5.0</span>
                  <span style={{ fontSize: 12, color: 'var(--muted-foreground)' }}>Ago. de 2026</span>
                </div>
                <Tip icon="✍️" title="Assistente de escrita com IA"
                  body={<>O botão <strong>Escrever com IA</strong> oferece oito modelos ou uma instrução personalizada para notas em branco. Em notas existentes, revise o conteúdo para melhorar o inglês, deixar mais formal, encurtar, expandir ou reescrever. Acrescente a resposta ou substitua o texto. Os atalhos iniciam modelos no editor.</>}
                />
                <Tip icon="⚙️" title="Melhorias nas configurações de IA"
                  body="A criação do índice fica indisponível até salvar o provedor e o modelo de vetores. Também foram corrigidos o vínculo do aviso sobre o agente local e a seta duplicada nas mensagens de erro."
                />
                <Tip icon="🎨" title="Tema claro no painel"
                  body="Os textos do painel usam variáveis de estilo, o que mantém a leitura em temas claros e escuros."
                />
              </div>

              {/* v0.4.0 */}
              <div style={{ marginBottom: 32 }}>
                <div style={{ display: 'flex', alignItems: 'center', gap: 10, marginBottom: 14 }}>
                  <span style={{ fontSize: 12, fontWeight: 700, color: 'var(--primary)', background: 'color-mix(in srgb, var(--primary) 10%, transparent)', border: '1px solid color-mix(in srgb, var(--primary) 25%, transparent)', padding: '3px 10px', borderRadius: 99 }}>v0.4.0</span>
                  <span style={{ fontSize: 12, color: 'var(--muted-foreground)' }}>Ago. de 2026</span>
                </div>
                <Tip icon="✨" title="Integração de IA"
                  body="Use Ollama, OpenAI, Anthropic, Google Gemini ou Groq. As chaves ficam no navegador e seguem apenas com a solicitação ao provedor, sem armazenamento ou logs no servidor do aplicativo."
                />
                <Tip icon="💬" title="Conversa com IA e RAG"
                  body="Abra o painel de conversa em qualquer nota. Use o contexto de uma nota ou de toda a biblioteca. Desative RAG para pedir uma resposta direta ao modelo."
                />
                <Tip icon="👤" title="Resumo sobre uma pessoa"
                  body="Procure um nome na aba Pessoas para reunir informações sobre ela nas suas notas e nos seus favoritos."
                />
                <Tip icon="🖊️" title="Assistência no editor"
                  body="Selecione texto para corrigir, reescrever, expandir, encurtar, explicar, organizar em tópicos ou extrair tarefas. As respostas aparecem à medida que são geradas."
                />
                <Tip icon="🏷️" title="Sugestões de título e etiquetas"
                  body="Após 30 caracteres, sugira um título e novas etiquetas com palavras separadas por hífens. Aceite ou dispense cada sugestão."
                />
                <Tip icon="📋" title="Resumos em notas, favoritos e cadernos"
                  body="Gere resumos em tópicos no painel da nota, no cartão do favorito ou no menu de contexto do caderno. Todos podem ser gerados de novo."
                />
                <Tip icon="📊" title="Resumo com IA"
                  body="O painel resume em um clique a atividade das notas de hoje ou desta semana."
                />
                <Tip icon="🌐" title="Análise do grafo"
                  body="O painel de IA encontra vínculos ausentes, agrupamentos de notas e lacunas entre pares com vizinhos em comum."
                />
                <Tip icon="🔗" title="Notas relacionadas e sugestões de vínculos"
                  body="O editor usa vetores para encontrar notas relacionadas. As sugestões procuram referências a outras notas que ainda não foram vinculadas."
                />
              </div>

              {/* v0.3.0 */}
              <div style={{ marginBottom: 32 }}>
                <div style={{ display: 'flex', alignItems: 'center', gap: 10, marginBottom: 14 }}>
                  <span style={{ fontSize: 12, fontWeight: 700, color: 'var(--primary)', background: 'color-mix(in srgb, var(--primary) 10%, transparent)', border: '1px solid color-mix(in srgb, var(--primary) 25%, transparent)', padding: '3px 10px', borderRadius: 99 }}>v0.3.0</span>
                  <span style={{ fontSize: 12, color: 'var(--muted-foreground)' }}>Ago. de 2026</span>
                </div>
                <Tip icon="🗑" title="Lixeira: recupere notas por 30 dias"
                  body="Notas excluídas podem ser recuperadas por 30 dias. Depois disso, são removidas automaticamente. A exclusão definitiva pede confirmação."
                />
                <Tip icon="📋" title="Colagem com ou sem formatação"
                  body="Colar de uma página preserva títulos, negrito, listas e vínculos seguros. A barra alterna entre colar com ou sem formatação e guarda a preferência."
                />
                <Tip icon="🗂" title="Sumário da nota"
                  body="O painel Estrutura reúne títulos de nível 1 a 4. Clique em um para ir à seção. A preferência de recolhimento é salva."
                />
                <Tip icon="📄" title="Exportação em PDF"
                  body="Use PDF no cabeçalho da nota para abrir uma versão para impressão e selecione Salvar como PDF no navegador."
                />
                <Tip icon="📐" title="Modelos com data automática"
                  body="Os nove modelos orientam o preenchimento e incluem a data atual quando aplicável. Há modelos de feedback, registro de decisão com nível de confiança e revisão semanal com avaliação."
                />
                <Tip icon="🔒" title="Reforços de segurança"
                  body="A atualização bloqueou vínculos inseguros na colagem, protegeu a busca de favoritos e notas, limitou solicitações de importação e validou entradas de notas, tarefas e pessoas. O limite de conteúdo é de 2 MB."
                />
              </div>

              {/* v0.2.2 */}
              <div style={{ marginBottom: 32 }}>
                <div style={{ display: 'flex', alignItems: 'center', gap: 10, marginBottom: 14 }}>
                  <span style={{ fontSize: 12, fontWeight: 700, color: 'var(--primary)', background: 'color-mix(in srgb, var(--primary) 10%, transparent)', border: '1px solid color-mix(in srgb, var(--primary) 25%, transparent)', padding: '3px 10px', borderRadius: 99 }}>v0.2.2</span>
                  <span style={{ fontSize: 12, color: 'var(--muted-foreground)' }}>Ago. de 2026</span>
                </div>
                <Tip icon="🎨" title="Novo seletor de cores"
                  body="A paleta oferece 25 cores prontas e um seletor personalizado. As últimas cinco cores ficam à mão e os realces incluem uma prévia."
                />
                <Tip icon="🏷️" title="Cores para notas e cadernos"
                  body="Clique com o botão direito para atribuir uma cor. As notas mostram a cor na borda e no fundo, tanto na barra lateral quanto na grade."
                />
                <Tip icon="↕️" title="Reordenação por arraste"
                  body="O arraste da barra lateral funciona com trackpads e telas sensíveis ao toque sem mover notas com um clique simples."
                />
                <Tip icon="🔒" title="Reforços de segurança"
                  body="A atualização reforçou a validação de endereços, filtros de busca e tipos de códigos de uso único, adicionou limites nas rotas de escrita e aplicou HSTS em todas as rotas."
                />
              </div>

              {/* v0.2.1 */}
              <div style={{ marginBottom: 32 }}>
                <div style={{ display: 'flex', alignItems: 'center', gap: 10, marginBottom: 14 }}>
                  <span style={{ fontSize: 12, fontWeight: 700, color: 'var(--primary)', background: 'color-mix(in srgb, var(--primary) 10%, transparent)', border: '1px solid color-mix(in srgb, var(--primary) 25%, transparent)', padding: '3px 10px', borderRadius: 99 }}>v0.2.1</span>
                  <span style={{ fontSize: 12, color: 'var(--muted-foreground)' }}>Ago. de 2026</span>
                </div>
                <Tip icon="🎉" title="Primeiros passos guiados"
                  body="Três etapas ajudam a criar a primeira nota e abrir o grafo."
                />
                <Tip icon="🔔" title="Lembretes de tarefas"
                  body="Se houver data e hora, o navegador avisa quando faltam até 15 minutos para o prazo."
                />
                <Tip icon="🔗" title="Menções sem vínculo"
                  body="O painel de referências mostra notas que citam o título atual como texto simples. Converta uma menção em vínculo com um clique."
                />
                <Tip icon="⏱️" title="Barra de status da nota"
                  body="Veja palavras, caracteres e tempo de leitura no rodapé da nota."
                />
              </div>

              {/* v0.2.0 */}
              <div style={{ marginBottom: 32 }}>
                <div style={{ display: 'flex', alignItems: 'center', gap: 10, marginBottom: 14 }}>
                  <span style={{ fontSize: 12, fontWeight: 700, color: 'var(--primary)', background: 'color-mix(in srgb, var(--primary) 10%, transparent)', border: '1px solid color-mix(in srgb, var(--primary) 25%, transparent)', padding: '3px 10px', borderRadius: 99 }}>v0.2.0</span>
                  <span style={{ fontSize: 12, color: 'var(--muted-foreground)' }}>Ago. de 2026</span>
                </div>
                <Tip icon="🗂️" title="Cadernos"
                  body="Agrupe notas em cadernos com nome. Recolha a barra lateral, arraste para reordenar e fixe notas importantes no topo."
                />
                <Tip icon="🗃️" title="Abas de notas"
                  body="Abra várias notas em abas que continuam após recarregar. Clique com o botão do meio para fechar."
                />
                <Tip icon="📝" title="Subnotas"
                  body="Organize notas em uma hierarquia para projetos ou séries de reuniões."
                />
                <Tip icon="🎨" title="12 temas"
                  body="Seis temas foram adicionados: Dotstell Light, Pure Light, Catppuccin Latte, Rosé Pine Dawn, Gruvbox Light e Catppuccin Mocha."
                />
                <Tip icon="📤" title="Exportar para Markdown"
                  body="Baixe qualquer nota como arquivo .md com um clique."
                />
              </div>

              {/* v0.1.0 */}
              <div style={{ marginBottom: 16 }}>
                <div style={{ display: 'flex', alignItems: 'center', gap: 10, marginBottom: 14 }}>
                  <span style={{ fontSize: 12, fontWeight: 700, color: 'var(--primary)', background: 'color-mix(in srgb, var(--primary) 10%, transparent)', border: '1px solid color-mix(in srgb, var(--primary) 25%, transparent)', padding: '3px 10px', borderRadius: 99 }}>v0.1.0</span>
                  <span style={{ fontSize: 12, color: 'var(--muted-foreground)' }}>Ago. de 2026 — Lançamento inicial</span>
                </div>
                <Tip icon="✍️" title="Notas com texto formatado"
                  body="O editor inclui comandos de barra, tabelas, blocos de código, listas de tarefas e vínculos entre notas."
                />
                <Tip icon="🌐" title="Grafo do conhecimento"
                  body="Veja notas conectadas no grafo e clique em um nó para abrir a nota. As referências são rastreadas automaticamente."
                />
                <Tip icon="👥" title="Pessoas"
                  body="Acompanhe contatos e colaboradores e vincule notas e tarefas a eles."
                />
                <Tip icon="✅" title="Tarefas"
                  body="Organize tarefas em um quadro Kanban, com prioridades, prazos e status. Vincule tarefas a pessoas."
                />
                <Tip icon="🔖" title="Favoritos"
                  body="Salve uma URL para preencher o título, a descrição e o ícone do site. Organize com etiquetas e encontre com a busca."
                />
              </div>

            </Section>

            {/* ABOUT */}
            <div style={{ paddingTop: 8, borderTop: '1px solid var(--border)' }}>
              <p style={{ fontSize: 13, color: 'var(--muted-foreground)', lineHeight: 1.7, margin: '12px 0' }}>
                O Dotstell é desenvolvido publicamente e tem código aberto sob a licença AGPL-3.0. Encontrou um erro ou quer sugerir algo? Abra uma issue no GitHub.
              </p>
              <div style={{ display: 'flex', gap: 20, flexWrap: 'wrap' }}>
                <a href="https://github.com/dotstell/dotstell/issues" target="_blank" rel="noopener noreferrer"
                  style={{ fontSize: 13, color: 'var(--primary)', textDecoration: 'none' }}>Relatar um erro →</a>
                <a href="https://github.com/dotstell/dotstell/issues" target="_blank" rel="noopener noreferrer"
                  style={{ fontSize: 13, color: 'var(--primary)', textDecoration: 'none' }}>Sugerir um recurso →</a>
                <a href={RELEASES_URL} target="_blank" rel="noopener noreferrer"
                  style={{ fontSize: 13, color: 'var(--muted-foreground)', textDecoration: 'none' }}>Notas de versão →</a>
              </div>
            </div>

    </div>
)

// ── page ─────────────────────────────────────────────────────────────────────

export default function HelpPage() {
  const { tier, showBottomNav } = useBreakpoint()
  const contentScrollRef = useRef<HTMLDivElement>(null)

  function scrollToSection(id: string) {
    const el = document.getElementById(id)
    const container = contentScrollRef.current
    if (!el || !container) return
    container.scrollTop += el.getBoundingClientRect().top - container.getBoundingClientRect().top
  }

  const pillNav = (
    <div style={{
      display: 'flex', gap: 6, overflowX: 'auto', scrollbarWidth: 'none', flexWrap: 'nowrap',
      padding: '10px 16px', borderBottom: '1px solid var(--border)',
    }}>
      {SECTIONS.map(s => (
        <button key={s.id} type="button" onClick={() => scrollToSection(s.id)} style={{
          display: 'inline-flex', alignItems: 'center', whiteSpace: 'nowrap',
          padding: '5px 12px', borderRadius: 20,
          backgroundColor: 'var(--secondary)', color: 'var(--muted-foreground)',
          fontSize: 12, border: 'none', cursor: 'pointer', flexShrink: 0, touchAction: 'manipulation',
        }}>
          {s.label}
        </button>
      ))}
    </div>
  )

  /* ── Mobile: fixed-height flex column — pill nav always visible, content scrolls ── */
  if (tier === 'compact') return (
    <AppLayout>
      <div style={{ display: 'flex', flexDirection: 'column', height: showBottomNav ? 'calc(var(--actual-vh, 100dvh) - 56px - env(safe-area-inset-bottom))' : 'var(--actual-vh, 100dvh)', overflow: 'hidden' }}>
        {/* Pill nav — always visible, never scrolls away */}
        <div style={{ flexShrink: 0, backgroundColor: 'var(--background)' }}>
          {pillNav}
        </div>
        {/* Content — scrolls independently */}
        <div ref={contentScrollRef} style={{ flex: 1, overflowY: 'auto', padding: '20px 16px 0', paddingBottom: showBottomNav ? 'calc(56px + env(safe-area-inset-bottom))' : 0 }}>
          {sectionContent}
        </div>
      </div>
    </AppLayout>
  )

  /* ── Desktop: two-panel fixed-height layout ── */
  return (
    <AppLayout>
      <div style={{ display: 'flex', flexDirection: 'column', height: '100dvh', overflow: 'hidden' }}>
        <div style={{ padding: '24px 32px 16px', flexShrink: 0, borderBottom: '1px solid var(--border)' }}>
          <h1 style={{ fontSize: 20, fontWeight: 700, color: 'var(--foreground)', margin: 0 }}>Ajuda e recursos</h1>
        </div>
        <div style={{ display: 'flex', flex: 1, overflow: 'hidden' }}>
          <nav style={{ width: 220, flexShrink: 0, borderRight: '1px solid var(--border)', padding: '24px 20px 24px 32px', overflowY: 'auto' }}>
            <div style={{ fontSize: 11, fontWeight: 600, color: 'var(--muted-foreground)', letterSpacing: '0.06em', textTransform: 'uppercase', marginBottom: 12 }}>Conteúdo</div>
            {SECTIONS.map(s => (
              <a key={s.id} href={`#${s.id}`}
                style={{ display: 'block', padding: '5px 0', fontSize: 13, color: 'var(--muted-foreground)', textDecoration: 'none', lineHeight: 1.4, transition: 'color 0.12s' }}
                onMouseEnter={e => { (e.currentTarget as HTMLAnchorElement).style.color = 'var(--foreground)' }}
                onMouseLeave={e => { (e.currentTarget as HTMLAnchorElement).style.color = 'var(--muted-foreground)' }}
              >{s.label}</a>
            ))}
          </nav>
          <div style={{ flex: 1, minWidth: 0, overflowY: 'auto', padding: '32px 40px 80px' }}>
            {sectionContent}
          </div>
        </div>
      </div>
    </AppLayout>
  )
}
