const crypto = require('crypto');
const fs = require('fs');

async function testPipeline() {
  const tokenList = await fetch('https://dev.neodomain.cn/agent/sts/oss/token', {
    method: 'GET',
    headers: {
      'accesstoken': 'eyJhbGciOiJIUzUxMiJ9.eyJ1c2VyVHlwZSI6IkVOVEVSUFJJU0UiLCJlbnRlcnByaXNlSWQiOiJlbnQtMTc3NDUwOTA4ODY3My1mOG01M3AiLCJ1c2VySWQiOiIyMDM3MTYzOTE0NTg4MDgyMTc2IiwiZW1haWwiOiIxMzkxNzE2NTc2NCIsInN1YiI6IjIwMzcxNjM5MTQ1ODgwODIxNzYiLCJpYXQiOjE3NzY3NzczOTgsIm5iZiI6MTc3Njc3NzM5OCwiZXhwIjoxNzc5MzY5Mzk4LCJpc3MiOiJ3bGluay1zeXN0ZW0iLCJhdWQiOlsid2xpbmstY2xpZW50cyJdLCJqdGkiOiIwNTk1Yzk1Mi03YjQ0LTRmYzQtYjMxOC0zMzVlNTAwNzc1NWMifQ.7aQSKU3HtvH4FLbohMfFW4czA1QhvJ5X_nqmcM5bEt4BMXa1tWcs9C-ZygAGRu_4tfbgk_Tr82bFlM_otccFqw',
      'Authorization': 'eyJhbGciOiJIUzUxMiJ9.eyJ1c2VyVHlwZSI6IkVOVEVSUFJJU0UiLCJlbnRlcnByaXNlSWQiOiJlbnQtMTc3NDUwOTA4ODY3My1mOG01M3AiLCJ1c2VySWQiOiIyMDM3MTYzOTE0NTg4MDgyMTc2IiwiZW1haWwiOiIxMzkxNzE2NTc2NCIsInN1YiI6IjIwMzcxNjM5MTQ1ODgwODIxNzYiLCJpYXQiOjE3NzY3NzczOTgsIm5iZiI6MTc3Njc3NzM5OCwiZXhwIjoxNzc5MzY5Mzk4LCJpc3MiOiJ3bGluay1zeXN0ZW0iLCJhdWQiOlsid2xpbmstY2xpZW50cyJdLCJqdGkiOiIwNTk1Yzk1Mi03YjQ0LTRmYzQtYjMxOC0zMzVlNTAwNzc1NWMifQ.7aQSKU3HtvH4FLbohMfFW4czA1QhvJ5X_nqmcM5bEt4BMXa1tWcs9C-ZygAGRu_4tfbgk_Tr82bFlM_otccFqw'
    }
  }).then(r => r.json());

  const { accessKeyId, accessKeySecret, securityToken, bucketName } = tokenList.data;
  
  const objectKey = `uvera/characters/test_${Date.now()}.jpg`;
  const contentType = 'image/jpeg';
  const date = new Date().toUTCString();
  const stringToSign = ["PUT", "", contentType, date, "x-oss-security-token:" + securityToken, "/" + bucketName + "/" + objectKey].join("\n");
  
  const signature = crypto.createHmac('sha1', accessKeySecret).update(stringToSign).digest('base64');
  const authorization = `OSS ${accessKeyId}:${signature}`;
  
  // DirectlyPUT to OSS like the worker does
  const ossUrl = `https://${bucketName}.oss-cn-shanghai.aliyuncs.com/${objectKey}`;
  const putRes = await fetch(ossUrl, {
    method: 'PUT',
    headers: {
      'Content-Type': contentType,
      'Date': date, // Worker restores this from x-uvera-date!
      'Authorization': authorization,
      'x-oss-security-token': securityToken
    },
    body: Buffer.from("hello world test buffer")
  });
  
  console.log('PUT Status:', putRes.status);
  const text = await putRes.text();
  if (text) {
    console.log('PUT Response:', text);
  } else {
    console.log('Upload OK!');
  }
}

testPipeline().catch(console.error);
