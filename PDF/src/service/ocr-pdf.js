const { exec } = require('child_process');
const fs = require('fs');
const pdfParse = require('pdf-parse');

function ocrPdf(inputPath) {
  const outputPath = inputPath.replace(/\.pdf$/i, '-ocr.pdf');

  return new Promise((resolve) => {
    const cmd = `
    ocrmypdf \
    --force-ocr \
    --skip-text \
    --rotate-pages \
    --deskew \
    --clean \
    --optimize 0 \
    --jobs 1 \
    -l eng+hin \
    "input.pdf" \
    "output.pdf"
      "${inputPath}"
      "${outputPath}"
    `;

    exec(cmd, (err,stdout, stderr) => {
        console.log("STDOUT:", stdout);
        console.log("STDERR:", stderr);
      if (err) {
        console.error("OCR ERROR:", err.message);
        return resolve(inputPath);
      }

      if (!fs.existsSync(outputPath)) {
        console.warn('OCR output missing');
        return resolve(inputPath);
      }

      const buffer = fs.readFileSync(outputPath);

      pdfParse(buffer)
        .then((data) => {
          console.log("===== OCR TEXT =====");
          console.log(data.text || "[NO TEXT]");
          console.log("====================");
          resolve(outputPath);
        })
        .catch((e) => {
          console.error("Text extract failed:", e.message);
          resolve(outputPath);
        });
    });
  });
}

module.exports = ocrPdf;