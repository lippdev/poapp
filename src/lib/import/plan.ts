import { dedupeContacts, parseContactsCsv, parseVcf } from './contacts'
import { parseEnex } from './evernote'
import { keepToNote, readKeepJson } from './keep'
import { containsActiveContent, extensionOf, hasUnsafePath } from './safety'
import type { DraftNote, PlannedContact, ReportKind, Reporter } from './types'
import { isIgnorable, MAX_NOTE_HTML, planMarkdownImport, type ImportPlan, type PlanOptions, type PlannedNote, type VaultFile } from './vault'

const decode = (data: Uint8Array) => new TextDecoder('utf-8').decode(data)
const norm = (p: string) => p.replace(/\\/g, '/').replace(/^\.?\/+/, '')
const baseName = (p: string) => p.slice(p.lastIndexOf('/') + 1)
const stem = (p: string) => baseName(p).replace(/\.[^.]+$/, '')

/**
 * Turns whatever the user chose into one plan. Evernote (.enex), Google Keep (Takeout JSON) and
 * contact files (.vcf, .csv) are recognised by what they contain; everything else goes through the
 * Markdown planner, which also reports the files nothing could read.
 */
export function planImport(input: VaultFile[], options: PlanOptions = {}): ImportPlan {
  const newId = options.newId ?? (() => crypto.randomUUID())

  const counts = new Map<ReportKind, Map<string, number>>()
  const report: Reporter = (kind, detail = '') => {
    const m = counts.get(kind) ?? new Map<string, number>()
    m.set(detail, (m.get(detail) ?? 0) + 1)
    counts.set(kind, m)
  }
  const total = (kind: ReportKind) => [...(counts.get(kind)?.values() ?? [])].reduce((a, b) => a + b, 0)
  const names = (kind: ReportKind) => [...(counts.get(kind)?.keys() ?? [])].filter(Boolean).slice(0, 3).join(', ')

  // Unsafe or hidden paths are left for the Markdown planner, which refuses and reports them.
  const candidates = input.filter(f => !hasUnsafePath(f.path) && !isIgnorable(norm(f.path)))
  const byPath = new Map(candidates.map(f => [norm(f.path).toLowerCase(), f]))

  const consumed = new Set<VaultFile>()
  const drafts: DraftNote[] = []
  const contacts: PlannedContact[] = []
  const keepStems = new Set<string>()

  for (const f of candidates) {
    const ext = extensionOf(f.path)
    const path = norm(f.path)

    if (ext === 'enex') {
      consumed.add(f)
      // Loops rather than push(...list): a large export would exceed the argument limit.
      for (const d of parseEnex(decode(f.data), stem(path).slice(0, 100).trim() || 'Evernote', path, report)) drafts.push(d)
    } else if (ext === 'vcf') {
      consumed.add(f)
      for (const c of parseVcf(decode(f.data), report)) contacts.push(c)
    } else if (ext === 'csv') {
      const parsed = parseContactsCsv(decode(f.data))
      if (parsed) { consumed.add(f); for (const c of parsed) contacts.push(c) }
    } else if (ext === 'json') {
      const keep = readKeepJson(f.data)
      if (!keep) continue
      consumed.add(f)
      keepStems.add(path.slice(0, -'.json'.length).toLowerCase())
      const dir = path.includes('/') ? path.slice(0, path.lastIndexOf('/') + 1) : ''
      const note = keepToNote(keep, path, rel => (hasUnsafePath(rel) ? null : byPath.get((dir + norm(rel)).toLowerCase())?.data ?? null), report)
      if (note) drafts.push(note)
    }
  }

  // Takeout repeats every Keep note as an .html page and adds a label list; they hold nothing new.
  if (keepStems.size) {
    for (const f of candidates) {
      const path = norm(f.path)
      const ext = extensionOf(path)
      const lower = baseName(path).toLowerCase()
      if (((ext === 'html' || ext === 'htm') && keepStems.has(path.replace(/\.[^.]+$/, '').toLowerCase())) ||
          lower === 'archive_browser.html' || lower === 'labels.txt') consumed.add(f)
    }
  }

  const markdown = planMarkdownImport(input.filter(f => !consumed.has(f)), options)

  // The last checks before saving, applied to everything the adapters produced.
  let refusedActive = 0
  let tooLarge = 0
  const adapted: PlannedNote[] = []
  for (const d of drafts) {
    if (containsActiveContent(d.html)) { refusedActive++; continue }
    if (d.html.length > MAX_NOTE_HTML) { tooLarge++; continue }
    adapted.push({
      id: newId(), path: d.path, title: d.title, html: d.html, tags: [...new Set(d.tags)],
      notebook: d.notebook, createdAt: d.createdAt, updatedAt: d.updatedAt, pinned: d.pinned,
      parentId: null, linkedIds: [],
    })
  }

  const issues = [...markdown.report.issues]
  const warnings = [...markdown.report.warnings]
  if (total('image-too-large')) issues.push(`Imagens ignoradas por exceder 500 KB: ${total('image-too-large')}.`)
  if (total('attachment-skipped')) issues.push(`Anexos não importados (PDFs, áudio …): ${total('attachment-skipped')}.`)
  if (total('link-removed')) issues.push(`Vínculos removidos por endereço inseguro: ${total('link-removed')}.`)
  if (total('encrypted-text')) issues.push(`Blocos de texto criptografado que não puderam ser lidos e ficaram de fora: ${total('encrypted-text')}.`)
  if (total('trashed-skipped')) issues.push(`Notas ignoradas na lixeira do Google Keep: ${total('trashed-skipped')}.`)
  if (total('extra-contact-fields')) issues.push('Endereços, aniversários, anotações e fotos dos contatos não são armazenados. A importação mantém nome, cargo, empresa, e-mail e telefone.')

  if (total('fake-image')) warnings.push(`Anexos recusados por não serem imagens válidas: ${total('fake-image')}.`)
  if (total('unsafe-svg')) warnings.push(`Imagens SVG recusadas por conter scripts ou referências externas: ${total('unsafe-svg')}.`)
  if (total('unreadable-file')) warnings.push(`Arquivos que não puderam ser lidos: ${total('unreadable-file')}. Ignorados: ${names('unreadable-file')}.`)
  if (total('xml-entities')) warnings.push(`Arquivos recusados por usar recursos XML não permitidos: ${total('xml-entities')}. Recusados: ${names('xml-entities')}.`)
  if (refusedActive) warnings.push(`Notas recusadas por conter scripts ou código inseguro: ${refusedActive}.`)
  if (tooLarge) warnings.push(`Notas ignoradas por exceder 2 MB de conteúdo: ${tooLarge}.`)

  const notes = [...markdown.notes, ...adapted]
  const notebooks = [...new Set([...markdown.notebooks, ...adapted.flatMap(n => (n.notebook ? [n.notebook] : []))])]
  const people = dedupeContacts(contacts)

  return {
    notes,
    contacts: people,
    notebooks,
    report: {
      notes: notes.length,
      contacts: people.length,
      notebooks: notebooks.length,
      images: { embedded: markdown.report.images.embedded + total('image-embedded'), skipped: markdown.report.images.skipped },
      links: markdown.report.links,
      issues,
      warnings,
    },
  }
}
