"use strict";

const fs = require("node:fs");
const path = require("node:path");
const puppeteer = require("puppeteer");
const { PDFDocument } = require("pdf-lib");
const {
  addExternalLinkAnnotation,
  linksForPage,
  loadLinkConfig,
} = require("./pdf-links.js");

const repositoryRoot = path.resolve(__dirname, "..");
const sourcePath = path.join(repositoryRoot, "academy-product-book.html");
const outputDirectory = path.join(repositoryRoot, "dist");
const outputPath = path.join(outputDirectory, "gbh-academy-product-book.pdf");

const cssPageWidth = 794;
const cssPageHeight = 1123;
const deviceScaleFactor = 3;
const pdfPageWidth = 595.276;
const pdfPageHeight = 841.89;

const systemChromePaths = [
  process.env.CHROME,
  "/Applications/Google Chrome.app/Contents/MacOS/Google Chrome",
  "/Applications/Chromium.app/Contents/MacOS/Chromium",
  "/usr/bin/google-chrome",
  "/usr/bin/chromium",
].filter(Boolean);

const findChrome = () =>
  systemChromePaths.find((candidate) => fs.existsSync(candidate)) ??
  puppeteer.executablePath();

const waitForImages = async (page) => {
  await page.waitForFunction(
    () => Array.from(document.images).every((image) => image.complete),
    { timeout: 180_000 },
  );

  const brokenImages = await page.$$eval("img", (images) =>
    images
      .filter((image) => image.naturalWidth === 0)
      .map((image) => image.getAttribute("src")),
  );

  if (brokenImages.length > 0) {
    throw new Error(`Failed to load images: ${brokenImages.join(", ")}`);
  }
};

const renderPdf = async () => {
  fs.mkdirSync(outputDirectory, { recursive: true });

  const browser = await puppeteer.launch({
    executablePath: findChrome(),
    headless: true,
    args: [
      "--allow-file-access-from-files",
      "--font-render-hinting=none",
      "--force-color-profile=srgb",
    ],
  });

  try {
    const page = await browser.newPage();
    await page.setViewport({
      width: cssPageWidth,
      height: cssPageHeight,
      deviceScaleFactor,
    });
    await page.goto(`file://${sourcePath}`, {
      waitUntil: "networkidle0",
      timeout: 180_000,
    });
    await page.evaluateHandle("document.fonts.ready");
    await waitForImages(page);

    await page.addStyleTag({
      content: `
        html, body { background: #fff !important; margin: 0 !important; }
        .deck, main.book { display: block !important; gap: 0 !important; padding: 0 !important; }
        .spread {
          width: ${cssPageWidth}px !important;
          height: ${cssPageHeight}px !important;
          margin: 0 !important;
          box-shadow: none !important;
          border-radius: 0 !important;
        }
      `,
    });

    const pageCount = await page.$$eval(".spread", (pages) => pages.length);
    if (pageCount === 0) {
      throw new Error("The source contains no .spread pages");
    }

    const pdf = await PDFDocument.create();
    const linkConfig = loadLinkConfig(repositoryRoot, "academy");
    let linkCount = 0;

    for (let index = 0; index < pageCount; index += 1) {
      await page.evaluate((visibleIndex) => {
        document.querySelectorAll(".spread").forEach((element, pageIndex) => {
          element.style.display = pageIndex === visibleIndex ? "block" : "none";
        });
        window.scrollTo(0, 0);
      }, index);
      await page.evaluate(
        () =>
          new Promise((resolve) => {
            requestAnimationFrame(() => requestAnimationFrame(resolve));
          }),
      );

      const screenshot = await page.screenshot({
        type: "jpeg",
        quality: 92,
        clip: {
          x: 0,
          y: 0,
          width: cssPageWidth,
          height: cssPageHeight,
        },
      });

      const image = await pdf.embedJpg(screenshot);
      const pdfPage = pdf.addPage([pdfPageWidth, pdfPageHeight]);
      pdfPage.drawImage(image, {
        x: 0,
        y: 0,
        width: pdfPageWidth,
        height: pdfPageHeight,
      });

      for (const link of linksForPage(linkConfig, index + 1)) {
        addExternalLinkAnnotation(pdf, pdfPage, link);
        linkCount += 1;
      }
    }

    fs.writeFileSync(outputPath, await pdf.save());
    const sizeMegabytes = (fs.statSync(outputPath).size / 1024 / 1024).toFixed(1);
    console.log(
      `Built ${path.relative(repositoryRoot, outputPath)}: ${pageCount} pages, ${sizeMegabytes} MB, ${linkCount} links`,
    );
  } finally {
    await browser.close();
  }
};

renderPdf().catch((error) => {
  console.error(error);
  process.exitCode = 1;
});
