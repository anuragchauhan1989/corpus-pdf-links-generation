const express = require('express');
const uploadFile = require('../middleware/uploadFile.js');
const validatePDF = require('../middleware/validateFile.js');
const { splitPDF, getStatus, downloadResult } = require('../controller/index.js');
const findPDFController = require('../controller/getPDF.js');
const router = express.Router();

router.post('/pdf', uploadFile.single('file'), validatePDF, splitPDF);
router.get('/status/:jobId', getStatus);
router.get('/download/:jobId', downloadResult);
router.get('/getpdf', findPDFController);

module.exports = router;
