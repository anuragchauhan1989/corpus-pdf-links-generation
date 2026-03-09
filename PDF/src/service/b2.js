const B2 = require('backblaze-b2');
require('dotenv').config();
const MAX_RETRY = 1;

const b2 = new B2({
  applicationKeyId: process.env.B2_KEY_ID,
  applicationKey: process.env.B2_APPLICATION_KEY
});

let authData = null;
let uploadCache = null;

async function authorizeOnce() {
  if (!authData) {
    authData = await b2.authorize();
  }
}

async function getFreshUploadUrl() {
  uploadCache = (await b2.getUploadUrl({
    bucketId: process.env.B2_BUCKET_ID
  })).data;
}

async function uploadToB2(buffer, fileName) {
  await authorizeOnce();

  for (let attempt = 0; attempt <= MAX_RETRY; attempt++) {
    try {
      if (!uploadCache) await getFreshUploadUrl();

      await b2.uploadFile({
        uploadUrl: uploadCache.uploadUrl,
        uploadAuthToken: uploadCache.authorizationToken,
        fileName,
        data: buffer,
        contentLength: buffer.length,
        contentType: 'application/pdf'
      });

      return `${authData.data.downloadUrl}/file/${process.env.B2_BUCKET_NAME}/${fileName}`;
    } catch (err) {
      uploadCache = null;

      if (attempt === MAX_RETRY) {
        throw new Error('B2 upload failed after retry');
      }

      await new Promise(r => setTimeout(r, 2000));
    }
  }
}

module.exports = uploadToB2;

