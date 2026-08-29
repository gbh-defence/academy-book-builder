# GBH Academy Product Book Builder

This repository contains the directly editable HTML and CSS source for the
GBH Academy product book and a reproducible PDF export command.

## Source files

- `academy-product-book.html` contains the page content and structure.
- `styles-division-book.css` contains the complete A4 layout and visual system.
- `assets/division-books/academy/` contains only images used by the current book.
- `data/academy-pdf-links.json` defines clickable areas in the exported PDF.

## Development

Open `academy-product-book.html` directly in a browser for a quick preview.

Install dependencies and verify the source:

```bash
npm ci
npm test
```

Build the final PDF:

```bash
npm run build
```

The output is written to `dist/gbh-academy-product-book.pdf`.

## Publishing note

This public repository intentionally excludes the other GBH division books,
working backups, unused photographs, and the history of the internal source
repository. No license is granted for GBH names, logos, photographs, or copy.
