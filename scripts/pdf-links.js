'use strict';

const fs = require('node:fs');
const path = require('node:path');
const { PDFName, PDFString } = require('pdf-lib');

const ALLOWED_PROTOCOLS = new Set(['https:', 'mailto:', 'tel:']);

function validateRect(rect, context) {
  if (!Array.isArray(rect) || rect.length !== 4 || rect.some((value) => !Number.isFinite(value))) {
    throw new Error(`${context}: rect must contain four finite numbers`);
  }

  const [left, top, width, height] = rect;
  if (left < 0 || top < 0 || width <= 0 || height <= 0 || left + width > 1 || top + height > 1) {
    throw new Error(`${context}: rect must fit within the normalized page bounds`);
  }
}

function validateUrl(url, context) {
  let parsed;
  try {
    parsed = new URL(url);
  } catch {
    throw new Error(`${context}: invalid URL ${JSON.stringify(url)}`);
  }

  if (!ALLOWED_PROTOCOLS.has(parsed.protocol)) {
    throw new Error(`${context}: unsupported URL protocol ${parsed.protocol}`);
  }
}

function validateLink(link, context) {
  if (!link || typeof link !== 'object') throw new Error(`${context}: link must be an object`);
  if (typeof link.label !== 'string' || !link.label.trim()) {
    throw new Error(`${context}: link must have a non-empty label`);
  }
  validateUrl(link.url, context);
  validateRect(link.rect, context);
}

function validateLinkConfig(config) {
  if (!config || typeof config !== 'object') throw new Error('PDF link config must be an object');
  if (config.homepage !== undefined) validateUrl(config.homepage, 'homepage');
  if (config.footer !== undefined) validateRect(config.footer, 'footer');
  if (!config.pages || typeof config.pages !== 'object' || Array.isArray(config.pages)) {
    throw new Error('PDF link config must define a pages object');
  }

  for (const [pageNumber, links] of Object.entries(config.pages)) {
    if (!/^\d+$/.test(pageNumber) || Number(pageNumber) < 1) {
      throw new Error(`Invalid PDF link page number: ${pageNumber}`);
    }
    if (!Array.isArray(links)) throw new Error(`Page ${pageNumber}: links must be an array`);
    links.forEach((link, index) => validateLink(link, `page ${pageNumber}, link ${index + 1}`));
  }

  if ((config.homepage === undefined) !== (config.footer === undefined)) {
    throw new Error('homepage and footer must be configured together');
  }

  return config;
}

function loadLinkConfig(repoRoot, key) {
  const configPath = path.join(repoRoot, 'data', `${key}-pdf-links.json`);
  if (!fs.existsSync(configPath)) return null;
  return validateLinkConfig(JSON.parse(fs.readFileSync(configPath, 'utf8')));
}

function linksForPage(config, pageNumber) {
  if (!config) return [];
  const links = [...(config.pages[String(pageNumber)] || [])];
  if (config.homepage && config.footer) {
    links.push({
      label: 'GBH Academy website',
      url: config.homepage,
      rect: config.footer,
    });
  }
  return links;
}

function normalizedRectToPdf(rect, page) {
  const [left, top, width, height] = rect;
  const { width: pageWidth, height: pageHeight } = page.getSize();
  const x = left * pageWidth;
  const y = pageHeight - (top + height) * pageHeight;
  return [x, y, x + width * pageWidth, y + height * pageHeight];
}

function addExternalLinkAnnotation(pdf, page, link) {
  validateLink(link, 'PDF annotation');
  const annotation = pdf.context.obj({
    Type: PDFName.of('Annot'),
    Subtype: PDFName.of('Link'),
    Rect: normalizedRectToPdf(link.rect, page),
    Border: [0, 0, 0],
    Contents: PDFString.of(link.label),
    A: {
      Type: PDFName.of('Action'),
      S: PDFName.of('URI'),
      URI: PDFString.of(link.url),
    },
  });
  page.node.addAnnot(pdf.context.register(annotation));
}

module.exports = {
  addExternalLinkAnnotation,
  linksForPage,
  loadLinkConfig,
  normalizedRectToPdf,
  validateLinkConfig,
};
