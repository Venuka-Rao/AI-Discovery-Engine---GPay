import { Roboto } from 'next/font/google'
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
    <html lang="en" className={roboto.variable}>
      <head>
        <link
          rel="stylesheet"
          href="https://fonts.googleapis.com/css2?family=Material+Symbols+Outlined:opsz,wght,FILL,GRAD@24,400,0,0&display=swap"
        />
      </head>
      <body className={roboto.className}>{children}</body>
    </html>
  )
}
