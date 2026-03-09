const axios = require('axios');
const PDFDOCUMENTS = require('../repositories/index.js');
const pdfdocuments = new PDFDOCUMENTS();

async function getPDFService(loanAgreementNo){
    try {
        const pdfData = await pdfdocuments.find(loanAgreementNo);
        if(!pdfData) throw new Error("PDF Data not found");
        console.log(pdfData);
        const url = pdfData.fileUrl;
        const response = await axios.get(url,{
            responseType:'arraybuffer'
        });
        const pdfBuffer = Buffer.from(response.data);
        return pdfBuffer;
    } catch (error) {
        throw new Error("PDF not found");
    }
}

module.exports = getPDFService;