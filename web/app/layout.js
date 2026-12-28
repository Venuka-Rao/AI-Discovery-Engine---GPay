import { Roboto } from 'next/font/google'
import { THEME_BOOTSTRAP } from '../lib/theme.js'
import ThemeProvider from '../components/ThemeProvider.js'
import './style.css'

const roboto = Roboto({
  subsets: ['latin'],
  weight: ['400', '500', '700'],
  display: 'swap',
  variable: '--font-roboto',
})

export const metadata = {
  title: 'Shared expense discovery · Research workspace',
  description:
    'Discovery research workspace exploring shared-expense settlement behaviour. Independent student research prototype — not an official Google product.',
  robots: { index: false, follow: false },
}

export default function Layout({ children }) {
  return (
    <html lang="en" suppressHydrationWarning className={roboto.variable}>
      <head>
        <link
          rel="stylesheet"
          href="https://fonts.googleapis.com/css2?family=Material+Symbols+Outlined:opsz,wght,FILL,GRAD@24,400,0,0&display=swap"
        />
        <script dangerouslySetInnerHTML={{ __html: THEME_BOOTSTRAP }} />
      </head>
      <body className={roboto.className}>
        <ThemeProvider>{children}</ThemeProvider>
      </body>
    </html>
  )
}
