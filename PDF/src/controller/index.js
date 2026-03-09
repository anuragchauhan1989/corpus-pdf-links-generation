const fs = require('fs');
const splitPDFAndUpload = require('../service/splite-pdf.js');
const ocrPdf = require('../service/ocr-pdf.js');

const jobs = new Map();
let isProcessing = false;
const queue = [];

function processQueue() {
    if (isProcessing || queue.length === 0) return;
    isProcessing = true;
    const { jobId, filePath, word } = queue.shift();
    runJob(jobId, filePath, word);
}

function splitPDF(req, res) {
    const filePath = req.file.path;
    const word = req.body.word;
    const jobId = Date.now().toString(36) + Math.random().toString(36).slice(2, 7);

    jobs.set(jobId, { status: 'queued', progress: 'Waiting in queue...' });
    queue.push({ jobId, filePath, word });
    res.json({ success: true, jobId });

    processQueue();
}

async function runJob(jobId, filePath, word) {
    jobs.get(jobId).status = 'processing';
    (async () => {
        let ocrPath;
        try {
            console.log(`[${jobId}] Word: ${word}, Path: ${filePath}`);
            jobs.get(jobId).progress = 'Running OCR...';

            ocrPath = await ocrPdf(filePath);
            const buffer = fs.readFileSync(ocrPath);

            jobs.get(jobId).progress = 'Splitting and uploading...';
            const response = await splitPDFAndUpload(buffer, word);

            let output = '';
            for (const [key, url] of Object.entries(response)) {
                output += `${key} ${url}\n`;
            }

            const job = jobs.get(jobId);
            job.status = 'done';
            job.progress = 'Complete';
            job.result = output;
            console.log(`[${jobId}] Done`);

        } catch (error) {
            console.error(`[${jobId}] Error:`, error);
            const job = jobs.get(jobId);
            job.status = 'error';
            job.progress = error.message;
        } finally {
            if (filePath && fs.existsSync(filePath)) fs.unlinkSync(filePath);
            if (ocrPath && fs.existsSync(ocrPath)) fs.unlinkSync(ocrPath);
            isProcessing = false;
            processQueue();
        }
    })();
}

function getStatus(req, res) {
    const job = jobs.get(req.params.jobId);
    if (!job) return res.status(404).json({ error: 'Job not found' });
    res.json({ status: job.status, progress: job.progress });
}

function downloadResult(req, res) {
    const job = jobs.get(req.params.jobId);
    if (!job || job.status !== 'done') {
        return res.status(404).json({ error: 'Not ready' });
    }

    res.setHeader('Content-Type', 'text/plain');
    res.setHeader('Content-Disposition', 'attachment; filename="pdf-links.txt"');
    res.send(job.result);

    jobs.delete(req.params.jobId);
}

module.exports = { splitPDF, getStatus, downloadResult, jobs };
