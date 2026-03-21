# Lambda: Video Faststart Processor

Automatically optimizes uploaded MP4/MOV videos for streaming by moving the moov atom to the front of the file (`-movflags +faststart`).

## Setup

### 1. Create the Lambda function

- **Runtime:** Node.js 22.x
- **Architecture:** x86_64
- **Memory:** 1024 MB
- **Timeout:** 5 minutes
- **Ephemeral storage:** 1024 MB (increase if videos are larger than ~500MB)

### 2. Add ffmpeg Lambda Layer

Use a pre-built ffmpeg layer. One popular option:

**ARN (us-east-2):** `arn:aws:lambda:us-east-2:635028556677:layer:ffmpeg:1`

Or build your own — search "ffmpeg lambda layer" for guides. The layer should place the ffmpeg binary at `/opt/bin/ffmpeg`.

If you can't find a layer for your region, you can use this one from serverlessrepo:
1. Go to AWS Serverless Application Repository
2. Search for "ffmpeg-lambda-layer"
3. Deploy it — this creates a layer in your account

### 3. Set up IAM permissions

The Lambda's execution role needs S3 access. Attach this policy:

```json
{
  "Version": "2012-10-17",
  "Statement": [
    {
      "Effect": "Allow",
      "Action": [
        "s3:GetObject",
        "s3:PutObject"
      ],
      "Resource": "arn:aws:s3:::1701investmentclub/*"
    }
  ]
}
```

### 4. Add S3 trigger

1. Go to S3 > `1701investmentclub` bucket > Properties > Event notifications
2. Create event notification:
   - **Name:** `video-upload-trigger`
   - **Event types:** `s3:ObjectCreated:*`
   - **Suffix filters (add all):** `.mp4`, `.mov`, `.m4v`
   - **Destination:** Lambda function > select your function

### 5. Deploy the code

Zip and upload `index.mjs`:

```bash
cd lambda
zip function.zip index.mjs
aws lambda update-function-code --function-name YOUR_FUNCTION_NAME --zip-file fileb://function.zip
```

## How it works

1. User uploads video to S3 via the web app
2. S3 triggers the Lambda
3. Lambda downloads the video, runs `ffmpeg -movflags +faststart -c copy` (no re-encoding, just moves metadata)
4. Lambda uploads the optimized file back to the same S3 key
5. Video now streams smoothly in the browser

## Cost

At ~6 videos every 2 months, this will cost less than $0.01/month.
