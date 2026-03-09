const { nanoid } = require('nanoid');
const { PDFDocument } = require('pdf-lib');
const uploadToB2 = require('./b2');
const findMobilePerPage = require('./read-pdf');
const PDFDOCUMENTS = require('../repositories');
const pdfdocuments = new PDFDOCUMENTS();

const UPLOAD_DELAY_MS = 400;

async function splitPDFAndUpload(buffer,word) {
  const { results, totalPages } = await findMobilePerPage(buffer,word);
  console.log("results:::",results);
  console.log("totalPages:::",totalPages);
  if (!totalPages) {
    throw new Error('PDF has no pages');
  }

  const originalPdf = await PDFDocument.load(buffer);
  const responseMap = {};

  for (let i = 0; i < results.length; i++) {
    const { page, mobileNo, loanNo } = results[i];
    const pageIndex = page - 1;

    const newPdf = await PDFDocument.create();
    const [copiedPage] = await newPdf.copyPages(originalPdf, [pageIndex]);
    newPdf.addPage(copiedPage);

    const pdfBytes = await newPdf.save();
    const id = nanoid(6);
    const fileName = `split-${id}.pdf`;

      const fileUrl = await uploadToB2(pdfBytes, fileName);

     // Map result
     responseMap[`${mobileNo}|${loanNo}`] = `https://pdf.cognigenai.in/corpus?loanNo=${id}`;

    const dbResponse = await pdfdocuments.create({
      loanAgreementNo:String(id),
      fileUrl:fileUrl
    });

    if (!dbResponse) {
      throw new Error('DB insert failed');
    }

    await new Promise(resolve => setTimeout(resolve, UPLOAD_DELAY_MS));
  }

  return responseMap;
}

module.exports = splitPDFAndUpload;
