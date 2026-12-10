// Bilan mensuel Arena 51 en PDF (jsPDF chargé à la demande), partagé via la feuille de partage.

import { Capacitor } from '@capacitor/core'
import { Directory, Filesystem } from '@capacitor/filesystem'
import { Share } from '@capacitor/share'
import { exerciseSeries } from './progress'
import { newRecords } from './records'
import { getInbox, getLogs } from './storage'

const n = (v: number) => String(Math.round(v)).replace(/\B(?=(\d{3})+(?!\d))/g, ' ')

export function monthLabel(month: string) {
  return new Date(`${month}-15T12:00:00`).toLocaleDateString('fr-BE', { month: 'long', year: 'numeric' })
}

export async function shareMonthlyReport(month: string) {
  const [{ jsPDF }, { default: autoTable }] = await Promise.all([import('jspdf'), import('jspdf-autotable')])
  const all = getLogs()
  const inbox = getInbox()
  const logs = all.filter((l) => l.finishedAt.slice(0, 7) === month).reverse()
  const before = all.filter((l) => l.finishedAt.slice(0, 7) < month)
  const records = [...new Set(logs.flatMap((l) => newRecords(l.exercises ?? [], before, inbox)))]
  const minutes = logs.reduce((a, l) => a + l.totalMs, 0) / 60000
  const rpes = logs.map((l) => l.rpe).filter((r): r is number => r != null)
  const top = exerciseSeries(logs, inbox).slice(0, 8)

  const doc = new jsPDF({ unit: 'mm', format: 'a4' })
  const ember: [number, number, number] = [232, 146, 58]
  doc.setFillColor(7, 8, 10)
  doc.rect(0, 0, 210, 34, 'F')
  doc.setTextColor(...ember)
  doc.setFont('helvetica', 'bold')
  doc.setFontSize(22)
  doc.text('ARENA 51', 14, 16)
  doc.setTextColor(244, 239, 230)
  doc.setFontSize(12)
  doc.text(`Bilan d'entraînement de ${monthLabel(month)}`, 14, 25)

  doc.setTextColor(20, 20, 20)
  doc.setFontSize(13)
  doc.text('En résumé', 14, 46)
  doc.setFont('helvetica', 'normal')
  doc.setFontSize(10.5)
  const summary = [
    `Séances : ${logs.length}   ·   Temps total : ${n(minutes)} min`,
    `Ressenti moyen : ${rpes.length ? (rpes.reduce((a, b) => a + b, 0) / rpes.length).toFixed(1) : '–'}/10`,
    `Exercices les plus travaillés : ${top.map((t) => t.name).slice(0, 5).join(', ') || '–'}`,
  ]
  summary.forEach((line, i) => doc.text(line, 14, 54 + i * 6.5))
  let y = 54 + summary.length * 6.5 + 4
  if (records.length) {
    doc.setFont('helvetica', 'bold')
    doc.text('Records du mois', 14, y)
    doc.setFont('helvetica', 'normal')
    records.slice(0, 10).forEach((r, i) => doc.text(`- ${r}`, 18, y + 6 + i * 5.5))
    y += 8 + Math.min(records.length, 10) * 5.5
  }

  autoTable(doc, {
    startY: y + 4,
    head: [['Date', 'Séance', 'Durée', 'Ressenti', 'Allégés']],
    body: logs.map((l) => [
      new Date(l.finishedAt).toLocaleDateString('fr-BE', { weekday: 'short', day: 'numeric' }),
      l.sessionTitle,
      `${Math.round(l.totalMs / 60000)} min`,
      l.rpe != null ? `${l.rpe}/10` : '–',
      String(l.blockLogs.filter((b) => b.dropped).length || '–'),
    ]),
    headStyles: { fillColor: ember, textColor: [20, 12, 4] },
    alternateRowStyles: { fillColor: [247, 244, 239] },
    styles: { fontSize: 9, cellPadding: 2.2 },
  })
  const pages = doc.getNumberOfPages()
  for (let p = 1; p <= pages; p++) {
    doc.setPage(p)
    doc.setFontSize(8)
    doc.setTextColor(130, 130, 130)
    doc.text(`Arena 51 · généré le ${new Date().toLocaleDateString('fr-BE')} · page ${p}/${pages}`, 105, 290, { align: 'center' })
  }

  const fileName = `Arena51-bilan-${month}.pdf`
  if (!Capacitor.isNativePlatform()) {
    doc.save(fileName)
    return
  }
  const data = doc.output('datauristring').split(',')[1]
  const file = await Filesystem.writeFile({ path: fileName, data, directory: Directory.Cache })
  await Share.share({ title: `Bilan Arena 51 — ${monthLabel(month)}`, files: [file.uri], dialogTitle: 'Partager le bilan' })
}
