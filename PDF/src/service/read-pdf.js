const fs = require('fs');
const path = require('path');
const os = require('os');
const { execSync } = require('child_process');
const pdfParse = require('pdf-parse');
const Tesseract = require('tesseract.js');
const sharp = require('sharp');

/**
 * MAIN FUNCTION
 */
async function findMobilePerPage(buffer,word) {

  const tempDir = path.join(os.tmpdir(), 'pdf-ocr-vertical');
  fs.mkdirSync(tempDir, { recursive: true });

  // clean temp
  for (const f of fs.readdirSync(tempDir)) {
    try { fs.unlinkSync(path.join(tempDir, f)); } catch {}
  }

  // save pdf
  const pdfPath = path.join(tempDir, 'input.pdf');
  fs.writeFileSync(pdfPath, buffer);

  // -----------------------------
  // Extract TEXT PER PAGE
  // -----------------------------
  const pageTexts = {};
  let pageIndex = 0;

  const parsed = await pdfParse(buffer, {
    pagerender: page => {
      const idx = pageIndex++;
      return page.getTextContent().then(tc => {
        pageTexts[idx] = tc.items.map(i => i.str).join(' ');
      });
    }
  });

  const totalPages = parsed.numpages;

  // -----------------------------
  // Convert PDF → IMAGES
  // -----------------------------
  const gsCmd =
    `gswin64c -dSAFER -dNOPAUSE -dBATCH ` +
    `-sDEVICE=png16m -r300 ` +
    `-sOutputFile="${path.join(tempDir, 'page-%03d.png').replace(/\\/g, '/')}" ` +
    `"${pdfPath.replace(/\\/g, '/')}"`;

  console.log('Converting PDF → images (Ghostscript)');
  execSync(gsCmd, { stdio: 'inherit' });

  // =====================================================
  // PER-PAGE MOBILE EXTRACTION (CORRECT LOGIC)
  // =====================================================
  const results = [];

  for (let i = 0; i < totalPages; i++) {

    const pageNumber = i + 1;
    let mobiles = [];
    let loans = [];
    // ---------- TEXT (PDF TEXT LAYER) ----------
    let textMatch = extractMobiles(pageTexts[i]);
    mobiles.push(...textMatch);
    textMatch = extractAccountNumbers(pageTexts[i]);
    loans.push(...textMatch);
    // ---------- OCR (IMAGE / ROTATED TEXT) ----------
    const imagePath = path.join(
      tempDir,
      `page-${String(pageNumber).padStart(3, '0')}.png`
    );

    if (fs.existsSync(imagePath)) {
      const meta = await sharp(imagePath).metadata();
      if (meta.width >= 50 && meta.height >= 50) {
        const ocrText = await ocrAllDirections(imagePath);
        let ocrMatch = extractMobiles(ocrText);
        mobiles.push(...ocrMatch);
        ocrMatch = extractAccountNumbers(ocrText);
        loans.push(...ocrMatch);
      }
    }

      console.log("Mobiles:::::::", mobiles);
      console.log("Loans:::::::::", loans);

      let allMobiles = mobiles.flatMap(m => 
        (typeof m === "string" && m) ? m.split(",") : []
      );

      let allLoans = loans.flatMap(l => 
        (typeof l === "string" && l) ? l.split(",") : []
      );

      // Numbers to remove
      const wordsToRemove = word ? word.split(",") : [];
      console.log("wordsToRemove::::", wordsToRemove);

      // Filter mobiles
      allMobiles = allMobiles.filter(m => !wordsToRemove.includes(m));

      // Add mobiles into remove list
      wordsToRemove.push(...allMobiles);

      // Filter loans
      allLoans = allLoans.filter(l => !wordsToRemove.includes(l));

      // Remove duplicates
      allMobiles = [...new Set(allMobiles)];
      allLoans = [...new Set(allLoans)];

      console.log("MOBILES:::::", allMobiles);
      console.log("LOANS::::::", allLoans);

    // Pick the first valid 10-digit mobile
    let mobileNo = 0;
    let loanNo = 0;
    for (let i = 0; i < allMobiles.length; i++) {
      if (allMobiles[i] && allMobiles[i].length === 10) {
        mobileNo = allMobiles[i];
        break;
      }
    }

    allLoans.sort((a,b) => a - b);

    if(allLoans.length>0) loanNo = allLoans[0];
   
      console.log("mobileNo--",mobileNo,"  ","loanNo--",loanNo);

    results.push({
      page: pageNumber,
      mobileNo,
      loanNo
    });
  }

  return { totalPages, results };
}

/**
 * OCR IN ALL DIRECTIONS (0°, 90°, 180°, 270°)
 */
async function ocrAllDirections(imagePath) {

  const angles = [0, 90, 180, 270];
  let combinedText = '';

  for (const angle of angles) {

    const tempImg =
      angle === 0
        ? imagePath
        : imagePath.replace('.png', `-${angle}.png`);

    if (angle !== 0) {
      await sharp(imagePath)
        .rotate(angle)
        .resize({ width: 2800, withoutEnlargement: true })
        .grayscale()
        .normalize()
        .toFile(tempImg);
    }

    try {
      const { data } = await Tesseract.recognize(
        tempImg,
        'eng',
        {
          preserve_interword_spaces: '1',
          tessedit_pageseg_mode: '6'
        }
      );
      combinedText += '\n' + data.text;
    } catch {}

    if (angle !== 0 && fs.existsSync(tempImg)) {
      fs.unlinkSync(tempImg);
    }
  }

  return combinedText;
}

/**
 * MOBILE NUMBER EXTRACTION (UNCHANGED - ALREADY CORRECT)
 */
function extractMobiles(text) {

  if (!text) return [];

  const found = new Set();

  // Label based (Hindi + English + OCR errors)
  const labelPattern = /(?:mob|Mob|MOB|MOb|mOb|phone|contact|loan|मो\.?|मौ\.?|फोन|संपर्क)\s*[:\-–—]*\s*(?:-\s*)?(?:\+91\s*)?([6-9]\d{9})/i;
                     // /(?:मो[०o.]?|मौ[०o.]?|loan|mob|Mob|MOB|phone|contact|फोन|संपर्क)\s*[:=\-–—]*\s*[\+91\s]*(\d[\d\s\-\.]{7,}\d)/gi;

  let match;
  while ((match = labelPattern.exec(text)) !== null) {
    const num = match[1].replace(/\D/g, '');
    if (/^[6-9]\d{9}$/.test(num)){
      found.add(num);
      break;
    }
  }

  // Raw standalone
  // const raw = text.match(/\b[6-9]\d{9}\b/g);
  // if (raw) raw.forEach(n => found.add(n));

  return [...found];
}

function extractAccountNumbers(text) {
  if (!text) return [];

  const regex = /\b(?:[A-Z]{2,6}\d{6,16}|\d{10,16})\b/g;
  return [...new Set(text.match(regex) || [])];
}

module.exports = findMobilePerPage;