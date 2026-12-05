import QRCode from 'qrcode'
import { useEffect, useState } from 'react'

/** A navy QR code on a transparent ground. `label` names it for screen readers. */
export default function Qr({ url, label }: { url: string; label: string }) {
  const [svg, setSvg] = useState('')
  useEffect(() => {
    let live = true
    QRCode.toString(url, { type: 'svg', margin: 1, color: { dark: '#2A287B', light: '#0000' } })
      .then((s) => { if (live) setSvg(s) })
      .catch(() => { if (live) setSvg('') })
    return () => { live = false }
  }, [url])
  return <span className="sw-qr" role="img" aria-label={label} dangerouslySetInnerHTML={{ __html: svg }} />
}
