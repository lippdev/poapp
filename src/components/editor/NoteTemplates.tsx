'use client'
import { createPortal } from 'react-dom'
import { X } from 'lucide-react'

interface Template {
  id: string
  label: string
  icon: string
  description: string
  title: string
  content: string
}

// {{DATE}} is replaced at selection time with the current formatted date
export const NOTE_TEMPLATES: Template[] = [
  {
    id: 'blank',
    label: 'Nota em branco',
    icon: '📄',
    description: 'Começar do zero',
    title: '',
    content: '<p></p>',
  },
  {
    id: '1on1',
    label: '1-on-1',
    icon: '👥',
    description: 'Notas estruturadas para conversas individuais',
    title: 'Conversa individual — ',
    content: `<h2>Notas de conversa individual</h2>
<p><strong>Data:</strong> {{DATE}}</p>
<p><strong>Com:</strong> </p>
<p><strong>Nível de energia:</strong> 🟢 Alto  ·  🟡 Médio  ·  🔴 Baixo</p>
<h3>O que mais preocupa você agora?</h3>
<p></p>
<h3>Novidades e andamento</h3>
<ul><li><p></p></li><li><p></p></li></ul>
<h3>Desafios e impedimentos</h3>
<ul><li><p></p></li></ul>
<h3>Carreira e desenvolvimento</h3>
<p>Metas, habilidades a desenvolver ou oportunidades para discutir:</p>
<h3>Feedback mútuo</h3>
<ul>
  <li><p><strong>Para a outra pessoa:</strong> </p></li>
  <li><p><strong>Para mim:</strong> </p></li>
</ul>
<h3>Próximas ações</h3>
<ul data-type="taskList">
  <li data-checked="false"><label><input type="checkbox"></label><div><p></p></div></li>
  <li data-checked="false"><label><input type="checkbox"></label><div><p></p></div></li>
</ul>
<p><strong>Próxima conversa individual:</strong> </p>`,
  },
  {
    id: 'meeting',
    label: 'Notas de reunião',
    icon: '📋',
    description: 'Pauta, decisões e próximas ações',
    title: 'Reunião — ',
    content: `<h2>Notas de reunião</h2>
<p><strong>Data:</strong> {{DATE}}</p>
<p><strong>Participantes:</strong> </p>
<p><strong>Objetivo:</strong> Qual decisão ou resultado esperamos desta reunião?</p>
<h3>Pauta</h3>
<ol><li><p></p></li><li><p></p></li></ol>
<h3>Pontos principais da discussão</h3>
<p></p>
<h3>Decisões tomadas</h3>
<ul><li><p></p></li></ul>
<h3>Assuntos adiados</h3>
<ul><li><p>Assuntos para retomar depois:</p></li></ul>
<h3>Próximas ações</h3>
<ul data-type="taskList">
  <li data-checked="false"><label><input type="checkbox"></label><div><p><strong>Responsável:</strong>  ·  <strong>Prazo:</strong> </p></div></li>
  <li data-checked="false"><label><input type="checkbox"></label><div><p><strong>Responsável:</strong>  ·  <strong>Prazo:</strong> </p></div></li>
</ul>
<p><strong>Próxima reunião:</strong> </p>`,
  },
  {
    id: 'decision',
    label: 'Registro de decisão',
    icon: '⚖️',
    description: 'Registre opções, justificativas e resultados',
    title: 'Decisão — ',
    content: `<h2>Registro de decisão</h2>
<p><strong>Data:</strong> {{DATE}}</p>
<p><strong>Situação:</strong> ✅ Decidido  ·  🔄 Em revisão  ·  ⏸ Em espera</p>
<p><strong>Confiança:</strong> Alta  ·  Média  ·  Baixa</p>
<p><strong>Partes interessadas:</strong> </p>
<h3>Contexto e problema</h3>
<p>Por que precisamos decidir? O que acontece se não decidirmos?</p>
<h3>Opções consideradas</h3>
<ul>
  <li><p><strong>Opção A:</strong>  — prós: , contras: </p></li>
  <li><p><strong>Opção B:</strong>  — prós: , contras: </p></li>
</ul>
<h3>Decisão</h3>
<blockquote><p></p></blockquote>
<h3>Justificativa</h3>
<p></p>
<h3>Riscos e contrapartidas</h3>
<ul><li><p></p></li></ul>
<h3>Próximos passos</h3>
<ul data-type="taskList">
  <li data-checked="false"><label><input type="checkbox"></label><div><p></p></div></li>
</ul>`,
  },
  {
    id: 'standup',
    label: 'Reunião diária',
    icon: '☀️',
    description: 'Ontem · Hoje · Impedimentos',
    title: 'Reunião diária — ',
    content: `<h2>Reunião diária</h2>
<p><strong>Data:</strong> {{DATE}}</p>
<p><strong>Foco:</strong> 🟢 Alto  ·  🟡 Médio  ·  🔴 Baixo</p>
<h3>Ontem</h3>
<ul><li><p></p></li><li><p></p></li></ul>
<h3>Foco de hoje</h3>
<ul data-type="taskList">
  <li data-checked="false"><label><input type="checkbox"></label><div><p></p></div></li>
  <li data-checked="false"><label><input type="checkbox"></label><div><p></p></div></li>
  <li data-checked="false"><label><input type="checkbox"></label><div><p></p></div></li>
</ul>
<h3>Impedimentos</h3>
<ul><li><p></p></li></ul>`,
  },
  {
    id: 'project',
    label: 'Plano de projeto',
    icon: '🗂',
    description: 'Metas, marcos, riscos e equipe',
    title: 'Projeto — ',
    content: `<h2>Plano de projeto</h2>
<p><strong>Situação:</strong> 🟡 Em andamento  ·  ✅ Concluído  ·  🔴 Bloqueado  ·  💡 Em planejamento</p>
<p><strong>Responsável:</strong> </p>
<p><strong>Data prevista:</strong> </p>
<h3>Visão geral</h3>
<p>O que estamos criando e por quê? Qual problema isso resolve?</p>
<h3>Metas e critérios de sucesso</h3>
<ul><li><p></p></li><li><p></p></li></ul>
<h3>Marcos</h3>
<ol><li><p></p></li><li><p></p></li><li><p></p></li></ol>
<h3>Riscos e medidas de mitigação</h3>
<ul><li><p><strong>Risco:</strong>  — <strong>Mitigação:</strong> </p></li></ul>
<h3>Questões em aberto</h3>
<ul><li><p></p></li></ul>
<h3>Próximas ações</h3>
<ul data-type="taskList">
  <li data-checked="false"><label><input type="checkbox"></label><div><p><strong>Responsável:</strong>  ·  <strong>Prazo:</strong> </p></div></li>
  <li data-checked="false"><label><input type="checkbox"></label><div><p></p></div></li>
</ul>`,
  },
  {
    id: 'weekly',
    label: 'Revisão semanal',
    icon: '📅',
    description: 'Conquistas, desafios e prioridades da próxima semana',
    title: 'Revisão semanal — ',
    content: `<h2>Revisão semanal</h2>
<p><strong>Semana de:</strong> {{DATE}}</p>
<p><strong>Avaliação da semana:</strong> ⭐⭐⭐⭐⭐  (remova estrelas para dar uma nota de 1 a 5)</p>
<h3>✅ Conquistas da semana</h3>
<ul><li><p></p></li><li><p></p></li></ul>
<h3>⚠️ Desafios e aprendizados</h3>
<ul><li><p></p></li></ul>
<h3>🎯 Três prioridades da próxima semana</h3>
<ul data-type="taskList">
  <li data-checked="false"><label><input type="checkbox"></label><div><p></p></div></li>
  <li data-checked="false"><label><input type="checkbox"></label><div><p></p></div></li>
  <li data-checked="false"><label><input type="checkbox"></label><div><p></p></div></li>
</ul>
<h3>📊 Números e métricas</h3>
<p></p>
<h3>🙏 Motivos para agradecer</h3>
<p></p>`,
  },
  {
    id: 'bug',
    label: 'Relato de erro',
    icon: '🐛',
    description: 'Passos para reproduzir e comparação com o esperado',
    title: 'Erro — ',
    content: `<h2>Relato de erro</h2>
<p><strong>Data:</strong> {{DATE}}</p>
<p><strong>Gravidade:</strong> 🔴 Crítica  ·  🟠 Alta  ·  🟡 Média  ·  🟢 Baixa</p>
<p><strong>Situação:</strong> 🆕 Novo  ·  🔄 Em andamento  ·  ✅ Corrigido</p>
<h3>Resumo</h3>
<p>Descreva o erro em uma linha:</p>
<h3>Passos para reproduzir</h3>
<ol><li><p></p></li><li><p></p></li><li><p></p></li></ol>
<h3>Comportamento esperado</h3>
<p></p>
<h3>Comportamento observado</h3>
<p></p>
<h3>Ambiente</h3>
<ul>
  <li><p><strong>Sistema operacional:</strong> </p></li>
  <li><p><strong>Navegador e versão:</strong> </p></li>
  <li><p><strong>Versão ou commit do aplicativo:</strong> </p></li>
</ul>
<h3>Correção proposta</h3>
<p></p>`,
  },
  {
    id: 'feedback',
    label: 'Feedback',
    icon: '💬',
    description: 'Método situação · comportamento · impacto',
    title: 'Feedback — ',
    content: `<h2>Notas de feedback</h2>
<p><strong>Data:</strong> {{DATE}}</p>
<p><strong>Para:</strong> </p>
<p><strong>Tipo:</strong> ⭐ Positivo  ·  🔧 Construtivo  ·  📋 Avaliação de desempenho</p>
<h3>Contexto</h3>
<p>A qual projeto, ciclo ou situação isso se refere?</p>
<h3>Situação</h3>
<p>Quando e onde aconteceu? Indique o evento ou período.</p>
<h3>Comportamento observado</h3>
<p>Quais ações você observou? Foque no comportamento, não na personalidade nem em suposições.</p>
<h3>Impacto</h3>
<p>Qual foi o efeito na equipe, no projeto, nos clientes ou nas partes interessadas?</p>
<h3>Resultado desejado</h3>
<p>O que você gostaria de manter, interromper ou mudar? Sugira ações específicas.</p>
<h3>Acompanhamento</h3>
<ul data-type="taskList">
  <li data-checked="false"><label><input type="checkbox"></label><div><p> — até </p></div></li>
</ul>`,
  },
]

interface Props {
  open: boolean
  onClose: () => void
  onSelect: (template: Template) => void
}

export function NoteTemplateModal({ open, onClose, onSelect }: Props) {
  if (!open || typeof document === 'undefined') return null

  return createPortal(
    <>
      {/* Backdrop */}
      <div
        onClick={onClose}
        style={{
          position: 'fixed', inset: 0, zIndex: 1000,
          backgroundColor: 'rgba(0,0,0,0.55)',
          backdropFilter: 'blur(3px)',
        }}
      />

      {/* Modal */}
      <div style={{
        position: 'fixed',
        top: '50%', left: '50%',
        transform: 'translate(-50%, -50%)',
        zIndex: 1001,
        width: '100%', maxWidth: 560,
        backgroundColor: 'var(--card)',
        border: '1px solid var(--border)',
        borderRadius: 16,
        boxShadow: '0 24px 64px rgba(0,0,0,0.5)',
        overflow: 'hidden',
      }}>
        {/* Header */}
        <div style={{
          display: 'flex', alignItems: 'center', justifyContent: 'space-between',
          padding: '18px 20px 14px',
          borderBottom: '1px solid var(--border)',
        }}>
          <div>
            <h2 style={{ margin: 0, fontSize: 16, fontWeight: 700, color: 'var(--foreground)' }}>
              Escolher um modelo
            </h2>
            <p style={{ margin: '2px 0 0', fontSize: 13, color: 'var(--muted-foreground)' }}>
              Escolha um ponto de partida para a nota
            </p>
          </div>
          <button
            type="button"
            onClick={onClose}
            style={{
              background: 'none', border: 'none', cursor: 'pointer',
              color: 'var(--muted-foreground)', padding: 6, borderRadius: 8,
              display: 'flex', alignItems: 'center',
            }}
            onMouseEnter={e => { (e.currentTarget as HTMLElement).style.background = 'var(--accent)'; (e.currentTarget as HTMLElement).style.color = 'var(--foreground)' }}
            onMouseLeave={e => { (e.currentTarget as HTMLElement).style.background = 'none'; (e.currentTarget as HTMLElement).style.color = 'var(--muted-foreground)' }}
          >
            <X size={18} />
          </button>
        </div>

        {/* Grid */}
        <div style={{
          display: 'grid',
          gridTemplateColumns: '1fr 1fr',
          gap: 10,
          padding: 16,
        }}>
          {NOTE_TEMPLATES.map(t => (
            <button
              key={t.id}
              type="button"
              onClick={() => { onSelect(t); onClose() }}
              style={{
                display: 'flex', alignItems: 'flex-start', gap: 12,
                padding: '14px 16px', borderRadius: 10,
                border: '1px solid var(--border)',
                backgroundColor: 'transparent',
                cursor: 'pointer', textAlign: 'left',
                transition: 'all 0.15s',
              }}
              onMouseEnter={e => {
                e.currentTarget.style.backgroundColor = 'color-mix(in srgb, var(--primary) 8%, transparent)'
                e.currentTarget.style.borderColor = 'color-mix(in srgb, var(--primary) 40%, transparent)'
              }}
              onMouseLeave={e => {
                e.currentTarget.style.backgroundColor = 'transparent'
                e.currentTarget.style.borderColor = 'var(--border)'
              }}
            >
              <span style={{ fontSize: 24, flexShrink: 0, lineHeight: 1, marginTop: 1 }}>{t.icon}</span>
              <div style={{ minWidth: 0 }}>
                <p style={{ margin: 0, fontSize: 14, fontWeight: 600, color: 'var(--foreground)' }}>{t.label}</p>
                <p style={{ margin: '3px 0 0', fontSize: 12, color: 'var(--muted-foreground)', lineHeight: 1.4 }}>{t.description}</p>
              </div>
            </button>
          ))}
        </div>
      </div>
    </>,
    document.body
  )
}

// Keep old NoteTemplates export for any remaining references
export function NoteTemplates({ onSelect }: { onSelect: (t: Template) => void }) {
  return (
    <div style={{ display: 'flex', flexDirection: 'column', gap: 6 }}>
      {NOTE_TEMPLATES.map(t => (
        <button key={t.id} type="button" onClick={() => onSelect(t)} style={{
          display: 'flex', alignItems: 'center', gap: 10,
          padding: '8px 12px', borderRadius: 8,
          border: '1px solid var(--border)', backgroundColor: 'transparent',
          cursor: 'pointer', textAlign: 'left', transition: 'all 0.15s',
        }}
          onMouseEnter={e => { e.currentTarget.style.backgroundColor = 'rgba(124,106,255,0.08)'; e.currentTarget.style.borderColor = 'var(--primary)44' }}
          onMouseLeave={e => { e.currentTarget.style.backgroundColor = 'transparent'; e.currentTarget.style.borderColor = 'var(--border)' }}
        >
          <span style={{ fontSize: 18 }}>{t.icon}</span>
          <span style={{ fontSize: 13, color: 'var(--foreground)' }}>{t.label}</span>
        </button>
      ))}
    </div>
  )
}
