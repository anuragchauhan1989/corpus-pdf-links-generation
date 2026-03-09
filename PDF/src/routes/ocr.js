const express = require('express');
const multer = require('multer');
const { exec } = require('child_process');
const fs = require('fs');
const pdfParse = require('pdf-parse/lib/pdf-parse.js');
const path = require('path');

const router = express.Router();
const upload = multer({ dest: 'uploads/' });

router.post('/upload', upload.single('pdf'), async (req, res) => {
  if (!req.file) {
    return res.status(400).json({ error: 'PDF file is required' });
  }

  const inputPdf = req.file.path;
  const ocrPdf = `uploads/ocr-${Date.now()}.pdf`;
  const finalPdf = `uploads/final-${Date.now()}.pdf`;

  const cleanup = () => {
    [inputPdf, ocrPdf, finalPdf].forEach(f => {
      if (fs.existsSync(f)) fs.unlinkSync(f);
    });
  };

  const pythonScript = path.resolve(__dirname,'..','add_bookmarks.py');

  exec(`ocrmypdf --force-ocr "${inputPdf}" "${ocrPdf}"`, (err) => {

    if (err) {
      cleanup();
      return res.status(500).json({ error: 'OCR failed' });
    }

    exec(`python "${pythonScript}" "${ocrPdf}" "${finalPdf}"`, async (err,stdout,stderr) => {

      if (err) {
        console.log("PYTHON ERROR:",err);
        console.log("STDERR:",stderr);
        cleanup();
        return res.status(500).json({ error: 'Bookmarking failed' });
      }
      console.log("PYTHON STDOUT:",stdout);

       try {
        const dataBuffer = fs.readFileSync(finalPdf);
        const pdfData = await pdfParse(dataBuffer);

        let text = pdfData.text
            .replace(/\r\n/g, " ")
            .replace(/\n/g, " ")
            .replace(/\s+/g, " ")
            .trim();


        const namePatterns = [
          /VERSUS\s+([A-Z\s]+?)(?:\s+\.\.\.ACCUSED|\s*$)/i,
          /1\.\s*\*\s*Name of\s+([A-Z\s]+?)\s+Defendant\/Accused/i,
          /B\.\s*Details of Accused.*?1\.Name:\s*([A-Z\s]+?)(?:\n|\s*2\.)/is,
          /To,\s*([A-Z\s]+?)\s*R\/A:/i,
          /Name of Borrower:\s*([A-Z\s]+)/i
        ];
        
        for (const pattern of namePatterns) {
          const match = text.match(pattern);
          if (match && match[1]) {
            personName = match[1].replace(/\s+/g, ' ').trim();
            break;
          }
        }
        
        console.log("NAME EXTRACTED:", personName);

          let agreementNo = null;

          const jaltwlMatch = text.match(/JALTWL\d+/i);
          if (jaltwlMatch) {
            console.log("FULL Agreement Number:::",jaltwlMatch[0]);
            agreementNo = jaltwlMatch[0].slice(-4);
          }

          if (!agreementNo) {
            const pattern = /\b(?:Agreement|Loan\s*Agreement|Agreement\s*Bearing|Agreement\s*Loan|Loan)\s*(?:No\.?|Number|Account\s*No\.?)\s*[:\-\s]*([A-Z0-9]{4,})\b/i;

            const match = text.match(pattern);
            if (match && match[1]) {
              console.log("Full aagag:::",match[1]);
              agreementNo = match[1].slice(-4);
            }
          }

          console.log("Agreement No (last 4):", agreementNo);

        if (!personName || !agreementNo) {
          throw new Error(`Could not find recipient name or agreement number in PDF. Name: ${personName}, Agreement: ${agreementNo}`);
        }

        const cleanName = personName.toLowerCase().replace(/[^a-z]/g, "_").replace(/_+/g, "_");
        const fileName = `${cleanName}_${agreementNo}.pdf`;

        console.log("Generated filename:", fileName);


          res.download(finalPdf, fileName, (err) => {
            cleanup();
            if (err) console.error(err);
          });


      } catch (error) {
        console.error("REAL ERROR:", error);
        cleanup();
        return res.status(500).json({ error: error.message });
      }

    });
  });

});

module.exports = router;