import { memo } from 'react'
import { BookOpen, ExternalLink, Phone } from 'lucide-react'
import { resources } from './report.ts'

export const Directory = memo(function Directory({
  h,
  items = resources,
}: {
  h: boolean
  items?: typeof resources
}) {
  return (
    <div className="directory">
      {items.map((r) => (
        <a key={r.url} className="row" target="_blank" href={r.url} rel="noreferrer noopener">
          <span className="round">{r.number ? <Phone /> : <BookOpen />}</span>
          <span>
            <strong>
              {r.name[+h]} {r.number && '· ' + r.number}
            </strong>
            <small>
              {r.note[+h]} · {r.origin}
            </small>
          </span>
          <ExternalLink size={16} />
        </a>
      ))}
      <small>
        {h
          ? 'स्रोत 13 दिसंबर 2026 को जाँचे गए। लिंक नई टैब में खुलते हैं।'
          : 'Listings checked 13 Dec 2026. Source links open in a new tab.'}
      </small>
    </div>
  )
})
