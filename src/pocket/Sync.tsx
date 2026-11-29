import { useEffect, useState } from 'react'
import type { Progress } from './progress'
import { decode, encode, linkFor, summary } from './sync'

// The screens for moving progress: send it (share, copy, or a QR for the
// other device's camera), paste a link in, and confirm the merge.

const lessons = (n: number) => `${n} lesson${n === 1 ? '' : 's'}`

/** A QR is only offered while it stays easy to scan off a screen. */
const QR_MAX = 1800

export function SendSheet({ progress, onClose }: { progress: Progress; onClose: () => void }) {
  const [link, setLink] = useState<string | null>(null)
  const [qr, setQr] = useState<string | null>(null)
  const [copied, setCopied] = useState(false)

  useEffect(() => {
    let live = true
    void encode(progress).then(async (code) => {
      if (!live) return
      const url = linkFor(code)
      setLink(url)
      if (url.length <= QR_MAX) {
        const { default: qrcode } = await import('qrcode-generator')
        const q = qrcode(0, 'L')
        q.addData(url)
        q.make()
        if (live) setQr(q.createSvgTag({ cellSize: 4, margin: 2, scalable: true }))
      }
    })
    return () => {
      live = false
    }
  }, [progress])

  const share = async () => {
    if (!link) return
    try {
      await navigator.share({ title: 'keytrainer pocket', text: 'My pocket progress — open on the other device:', url: link })
    } catch {
      // Cancelled, or no share sheet: copying is right there.
    }
  }
  const copy = async () => {
    if (!link) return
    try {
      await navigator.clipboard.writeText(link)
      setCopied(true)
      window.setTimeout(() => setCopied(false), 1800)
    } catch {
      // No clipboard permission: the link is selectable below.
    }
  }
  const s = summary(progress)

  return (
    <div className="modal" role="dialog" aria-modal="true" aria-label="send progress" onClick={onClose}>
      <div className="modal-box" onClick={(e) => e.stopPropagation()}>
        <h3>Send to another device</h3>
        <p>
          {s.xp} XP · {lessons(s.lessons)}. Open the link on the other device, or paste it there under settings: the two are merged, nothing
          is lost on either side.
        </p>
        {qr && <div className="qr" aria-label="QR code of the link" dangerouslySetInnerHTML={{ __html: qr }} />}
        {link && !qr && <p className="settings-note">Too much progress for a QR code: share or copy the link.</p>}
        {typeof navigator.share === 'function' && (
          <button type="button" className="btn btn-main" disabled={!link} onClick={share}>
            share link
          </button>
        )}
        <button type="button" className={typeof navigator.share === 'function' ? 'btn btn-ghost' : 'btn btn-main'} disabled={!link} onClick={copy}>
          {copied ? 'copied ✓' : 'copy link'}
        </button>
        <button type="button" className="btn btn-ghost" onClick={onClose}>
          close
        </button>
      </div>
    </div>
  )
}

export function PasteBox({ onProgress }: { onProgress: (p: Progress) => void }) {
  const [text, setText] = useState('')
  const [bad, setBad] = useState(false)
  const receive = async () => {
    const p = await decode(text)
    if (p) onProgress(p)
    else setBad(true)
  }
  return (
    <div className="paste">
      <textarea
        value={text}
        onChange={(e) => {
          setText(e.target.value)
          setBad(false)
        }}
        placeholder="paste a link from another device"
        rows={2}
        aria-label="link from another device"
        aria-invalid={bad || undefined}
      />
      {bad && <p className="paste-bad">That isn’t a pocket progress link.</p>}
      <button type="button" className="btn btn-ghost" disabled={!text.trim()} onClick={receive}>
        receive
      </button>
    </div>
  )
}

export function ImportModal({ here, there, onMerge, onCancel }: { here: Progress; there: Progress; onMerge: () => void; onCancel: () => void }) {
  const a = summary(here)
  const b = summary(there)
  return (
    <div className="modal" role="dialog" aria-modal="true" aria-label="progress from another device">
      <div className="modal-box">
        <h3>Progress from another device</h3>
        <div className="compare">
          <div>
            <span>that device</span>
            <b>{b.xp} XP</b>
            <small>
              {lessons(b.lessons)} · {b.known} known
            </small>
          </div>
          <div>
            <span>this device</span>
            <b>{a.xp} XP</b>
            <small>
              {lessons(a.lessons)} · {a.known} known
            </small>
          </div>
        </div>
        <p>Merging keeps the further-along record of every lesson and question from both. Nothing here is lost.</p>
        <button type="button" className="btn btn-main" onClick={onMerge} autoFocus>
          merge into this device
        </button>
        <button type="button" className="btn btn-ghost" onClick={onCancel}>
          not now
        </button>
      </div>
    </div>
  )
}

/** Progress carried in the page's own link (#sync=…), once; the hash is cleared either way. */
export async function progressInLink(): Promise<Progress | null> {
  if (!location.hash.includes('sync=')) return null
  const p = await decode(location.hash)
  history.replaceState(null, '', location.pathname + location.search)
  return p
}
