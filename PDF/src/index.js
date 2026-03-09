const express = require('express');
const cors = require('cors');
const apiRouter = require('./routes');
const { serverConfig } = require('./config');
const ocrRouter = require('./routes/ocr.js')

const app = express();

app.use(cors({
    origin: "*",
    exposedHeaders: ["Content-Disposition"]
}));
app.use(express.json());
app.use(express.urlencoded({ extended: true }));

app.use('/api', apiRouter);
app.use('/api',ocrRouter);
app.listen(serverConfig.PORT, () => {
    console.log('Server is up on PORT:', serverConfig.PORT);
});