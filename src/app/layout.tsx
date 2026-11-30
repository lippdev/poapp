import type { Metadata, Viewport } from 'next'
import { cookies } from 'next/headers'
import './globals.css'
import { Toaster } from 'sonner'
import { ChunkErrorReload } from '@/components/ChunkErrorReload'

export const metadata: Metadata = {
  title: { default: 'Synapse', template: '%s · Synapse' },
  description: 'Um espaço de trabalho para gestão de produtos, conhecimento e automação.',
  authors: [{ name: 'Dotstell contributors', url: 'https://github.com/dotstell/dotstell' }],
  icons: {
    icon: { url: '/synapse.svg', type: 'image/svg+xml' },
    apple: '/synapse-touch-icon.png',
  },
}

// Android Chrome otherwise leaves the layout viewport full-height and only shrinks and pans
// the visual one when the keyboard opens, which is what opened a blank band above the keyboard.
// 'resizes-content' makes the layout viewport shrink with it (iOS Safari ignores this, which
// is why AppLayout also tracks visualViewport.offsetTop).
export const viewport: Viewport = {
  width: 'device-width',
  initialScale: 1,
  interactiveWidget: 'resizes-content',
}

const VALID_THEMES = ['dotstell','dracula','one-dark','tokyo-night','nord','solarized-dark','catppuccin','solarized-light','github-light','plain-light','pure-light','catppuccin-latte','rose-pine-dawn','gruvbox-light']
const LIGHT_THEMES = ['plain-light','pure-light','solarized-light','github-light','catppuccin-latte','rose-pine-dawn','gruvbox-light']

// Minimal client script: only sets colorScheme (cannot be done server-side)
// and syncs cookie from localStorage for first-time visitors who have no cookie yet.
const syncScript = `(function(){
  var valid = ${JSON.stringify(VALID_THEMES)};
  var light = ${JSON.stringify(LIGHT_THEMES)};
  var t = document.documentElement.getAttribute('data-theme') || 'dotstell';
  document.documentElement.style.colorScheme = light.indexOf(t) !== -1 ? 'light' : 'dark';
  var ls = localStorage.getItem('dotstell-theme');
  if (ls && valid.indexOf(ls) !== -1 && ls !== t) {
    document.documentElement.setAttribute('data-theme', ls);
    document.documentElement.style.colorScheme = light.indexOf(ls) !== -1 ? 'light' : 'dark';
    document.cookie = 'dotstell-theme=' + ls + ';path=/;max-age=31536000;samesite=lax';
  }
  if (window.innerWidth < 768) document.documentElement.setAttribute('data-mobile', '1');
})()`

export default async function RootLayout({ children }: { children: React.ReactNode }) {
  const cookieStore = await cookies()
  const rawTheme = cookieStore.get('dotstell-theme')?.value ?? ''
  const theme = VALID_THEMES.includes(rawTheme) ? rawTheme : 'dotstell'
  const isLight = LIGHT_THEMES.includes(theme)

  return (
    <html
      lang="pt-BR"
      data-theme={theme}
      style={{ colorScheme: isLight ? 'light' : 'dark' }}
      suppressHydrationWarning
    >
      <head>
        {/* Sync colorScheme and handle first-visit (no cookie yet) before paint */}
        <script dangerouslySetInnerHTML={{ __html: syncScript }} />
      </head>
      <body>
        {children}
        <ChunkErrorReload />
        <Toaster position="bottom-right" richColors containerAriaLabel="Notificações" toastOptions={{ closeButtonAriaLabel: 'Fechar notificação' }} />
      </body>
    </html>
  )
}
