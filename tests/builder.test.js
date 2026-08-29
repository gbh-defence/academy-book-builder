"use strict";

const assert = require("node:assert/strict");
const fs = require("node:fs");
const path = require("node:path");
const test = require("node:test");
const { linksForPage, loadLinkConfig } = require("../scripts/pdf-links.js");

const repositoryRoot = path.resolve(__dirname, "..");
const htmlPath = path.join(repositoryRoot, "academy-product-book.html");
const html = fs.readFileSync(htmlPath, "utf8");
const pages = html.split("<article ").slice(1);

test("the book contains 38 sequential A4 pages", () => {
  assert.equal(pages.length, 38);
  pages.forEach((page, index) => {
    const pageNumber = String(index + 1).padStart(2, "0");
    assert.match(page, new RegExp(`data-pg="${pageNumber}"`));
  });
});

test("the HTML uses the bundled stylesheet", () => {
  assert.match(
    html,
    /<link rel="stylesheet" href="styles-division-book\.css">/,
  );
  assert.ok(
    fs.existsSync(path.join(repositoryRoot, "styles-division-book.css")),
  );
});

test("every local source reference resolves inside the repository", () => {
  const references = [
    ...html.matchAll(/(?:src|href)="((?:assets|styles)[^"]+)"/g),
  ].map((match) => match[1]);

  assert.ok(references.length > 70);
  for (const reference of references) {
    assert.ok(
      fs.existsSync(path.join(repositoryRoot, reference)),
      `Missing source file: ${reference}`,
    );
  }
});

test("every page includes at least one image", () => {
  pages.forEach((page, index) => {
    assert.match(page, /<img /, `Page ${index + 1} has no image`);
  });
});

test("PDF links use supported destinations within page bounds", () => {
  const config = loadLinkConfig(repositoryRoot, "academy");
  const supportedProtocol = /^(https?:|mailto:|tel:)/;

  for (let pageNumber = 1; pageNumber <= pages.length; pageNumber += 1) {
    for (const link of linksForPage(config, pageNumber)) {
      assert.match(link.url, supportedProtocol);
      const [x, y, width, height] = link.rect;
      assert.ok(x >= 0 && y >= 0 && width > 0 && height > 0);
      assert.ok(x + width <= 1 && y + height <= 1);
    }
  }
});
