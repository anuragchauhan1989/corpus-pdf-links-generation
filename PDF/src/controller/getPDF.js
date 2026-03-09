const getPDFService = require('../service/getPDF.js');
async function findPDFController(req,res){
    try {
        const pdfBuffer = await getPDFService(req.query.loanAgreementNo);
            res.set({
              'Content-Type': 'application/pdf',
              'Content-Disposition': 'inline; filename="document.pdf"',
              'Content-Length': pdfBuffer.length
            });
        return res.send(pdfBuffer);
    } catch (error) {
        return res.json({
            success:false,
            data:{},
            error:error.message
        })
    }
}

module.exports = findPDFController;