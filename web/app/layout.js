
import './style.css'

export const metadata = {
  title: 'Shared expense discovery · Research workspace',
  description:
    'Discovery research workspace exploring shared-expense settlement behaviour. Independent student research prototype — not an official Google product.',
  robots: { index: false, follow: false },
}

export default function Layout({ children }) {
  return (
    <html lang="en" >
      <head>
        <link
          rel="stylesheet"
          href="https://fonts.googleapis.com/css2?family=Material+Symbols+Outlined:opsz,wght,FILL,GRAD@24,400,0,0&display=swap"
        />
      </head>
      <body >{children}</body>
    </html>
  )
}
