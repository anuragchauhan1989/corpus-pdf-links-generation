const fs = require('fs');

function validatePDF(req, res, next) {
    try {
        const fd = fs.openSync(req.file.path, 'r');
        const buffer = Buffer.alloc(5);
        fs.readSync(fd, buffer, 0, 5, 0);
        fs.closeSync(fd);

        if (buffer.toString() !== '%PDF-') {
            return res.status(400).json({ message: 'Invalid PDF file' });
        }

        next();
    } catch (err) {
        return res.status(400).json({ message: err.message });
    }
}

module.exports = validatePDF;
