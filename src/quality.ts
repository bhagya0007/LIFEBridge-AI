// Optional dev-server tools. Alt+Q loads them on demand. No report content is logged.
import axe from 'axe-core'
export function enableCheck() {
  const run = document.createElement('button')
  run.id = 'qa-control'
  run.textContent = 'Run local accessibility check'
  const result = document.createElement('output')
  result.style.whiteSpace = 'pre-wrap'
  const panel = document.createElement('aside')
  panel.append(run, result)
  panel.style.cssText = 'margin:12px;color:#153540'
  document.body.append(panel)
  run.onclick = async () => {
    result.textContent = 'Checking…'
    const report = await axe.run(document.querySelector('#root')!, {
      runOnly: { type: 'tag', values: ['wcag2a', 'wcag2aa', 'wcag21a', 'wcag21aa', 'wcag22aa'] },
    })
    result.textContent = JSON.stringify(
      {
        checksPassed: report.passes.length,
        needsReview: report.incomplete.map((v) => [v.id, v.nodes.map((x) => x.target)]),
        issues: report.violations.map((v) => [
          v.id,
          v.nodes.map((x) => [x.target, x.failureSummary]),
        ]),
      },
      null,
      2,
    )
  }
  const screens = document.createElement('button')
  screens.textContent = 'Check mobile layouts'
  screens.onclick = () => {
    screens.disabled = true
    const stage = document.createElement('div')
    stage.style.cssText = 'display:flex; gap:14px; max-width:100%; overflow:auto;'
    for (const width of [320, 390, 768, 880]) {
      const frame = document.createElement('iframe')
      frame.width = String(width)
      frame.height = '1500'
      frame.title = 'Preview ' + width
      frame.style.border = '1px solid gray'
      const box = document.createElement('div')
      const indicator = document.createElement('p')
      box.append(indicator, frame)
      stage.append(box)
      frame.onload = () => {
        const doc = frame.contentDocument!
        const check = () => {
          indicator.textContent =
            width +
            'px / ' +
            (doc.documentElement.scrollWidth > doc.documentElement.clientWidth
              ? 'horizontal overflow'
              : 'fits')
        }
        new ResizeObserver(check).observe(doc.body)
        check()
      }
      frame.src = './'
    }
    panel.append(stage)
  }
  panel.append(screens)
}
