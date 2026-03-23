# Unilights WhatsApp Web Analyser — AWS + MongoDB Deployment Guide

Follow these steps **in order**. Every command is written to be copy-pasted directly.

---

## PART 1 — Prerequisites (Do this once on your local Mac)

### Step 1.1 — Install AWS CLI

```bash
brew install awscli
```

Then configure it with your AWS credentials:

```bash
aws configure
```

Enter when prompted:
- **AWS Access Key ID** → from AWS Console → IAM → Your User → Security Credentials → Create Access Key
- **AWS Secret Access Key** → same page
- **Default region** → `ap-south-1` (Mumbai) or your preferred region
- **Default output format** → `json`

Verify it works:
```bash
aws sts get-caller-identity
```
You should see your account ID.

### Step 1.2 — Install Docker Desktop

Download and install from: https://www.docker.com/products/docker-desktop/

Verify:
```bash
docker --version
```

---

## PART 2 — MongoDB Atlas Setup

### Step 2.1 — Create a Free Cluster (or use your existing one)

1. Go to https://cloud.mongodb.com
2. Click **Create a new project** → name it `unilights`
3. Click **Build a Database** → choose **M0 Free** (or M10+ for production)
4. Region → pick **AWS / Mumbai (ap-south-1)** (same region as your ECS)
5. Cluster name → `unilights-cluster`
6. Click **Create**

### Step 2.2 — Create a Database User

1. Left sidebar → **Database Access** → **Add New Database User**
2. Authentication: Username + Password
3. Username: `unilights`
4. Password: Generate a strong password, **COPY IT NOW** (you won't see it again)
5. Database User Privileges: **Read and write to any database**
6. Click **Add User**

### Step 2.3 — Whitelist Your IP (for now, allow all for ECS)

1. Left sidebar → **Network Access** → **Add IP Address**
2. Click **Allow Access From Anywhere** → `0.0.0.0/0`
   - ⚠️ For production, set this to your ECS NAT Gateway IP later
3. Click **Confirm**

### Step 2.4 — Get Your Connection String

1. Click **Connect** on your cluster
2. Choose **Drivers** → Node.js
3. Copy the connection string. It looks like:
   ```
   mongodb+srv://unilights:<password>@unilights-cluster.xxxxx.mongodb.net/?retryWrites=true&w=majority
   ```
4. Replace `<password>` with your actual password from Step 2.2
5. Add the database name: change `mongodb.net/` to `mongodb.net/whatsapp-bot`

Your final MONGODB_URI:
```
mongodb+srv://unilights:YOURPASSWORD@unilights-cluster.xxxxx.mongodb.net/whatsapp-bot?retryWrites=true&w=majority
```
**Save this — you'll need it multiple times.**

---

## PART 3 — Google Service Account Setup

> Skip if you already have a `service-account.json` working locally.

### Step 3.1 — Create Service Account

1. Go to https://console.cloud.google.com
2. Select your project (or create one)
3. Left menu → **IAM & Admin** → **Service Accounts**
4. Click **Create Service Account**
   - Name: `whatsapp-bot`
   - Click **Create and Continue** → **Done**
5. Click on the created service account → **Keys** tab → **Add Key** → **JSON**
6. A JSON file downloads to your computer — this is your `service-account.json`

### Step 3.2 — Share Google Sheet with Service Account

1. Open `service-account.json`, find the `client_email` field (looks like `whatsapp-bot@project.iam.gserviceaccount.com`)
2. Open your Google Sheet
3. Click **Share** (top right) → paste the client email → give **Editor** access → **Send**

### Step 3.3 — Enable Google Sheets API

1. Go to https://console.cloud.google.com/apis/library
2. Search **Google Sheets API** → **Enable**

---

## PART 4 — AWS Setup

### Step 4.1 — Create ECR Repository (image storage)

```bash
# Replace ap-south-1 with your region if different
aws ecr create-repository \
  --repository-name unilights-whatsapp-bot \
  --region ap-south-1
```

Note the `repositoryUri` in the output, it looks like:
```
123456789012.dkr.ecr.ap-south-1.amazonaws.com/unilights-whatsapp-bot
```
**Save this as ECR_URI.**

### Step 4.2 — Build and Push Docker Image

```bash
cd /Users/roshankumarnayak/Documents/projects/whatsapp-bot

# Login to ECR (replace ACCOUNT_ID and REGION)
aws ecr get-login-password --region ap-south-1 | \
  docker login --username AWS --password-stdin \
  ACCOUNT_ID.dkr.ecr.ap-south-1.amazonaws.com

# Build the image
docker build -t unilights-whatsapp-bot .

# Tag it
docker tag unilights-whatsapp-bot:latest \
  ACCOUNT_ID.dkr.ecr.ap-south-1.amazonaws.com/unilights-whatsapp-bot:latest

# Push it
docker push \
  ACCOUNT_ID.dkr.ecr.ap-south-1.amazonaws.com/unilights-whatsapp-bot:latest
```

This will take 5-10 minutes on the first push (Chromium + Node dependencies are large).

### Step 4.3 — Store Secrets in AWS Secrets Manager

Run this once. Replace every `PLACEHOLDER` with your actual values:

```bash
# Convert your service-account.json to a single-line string
GOOGLE_CREDS=$(cat service-account.json | jq -c .)

# Create the secret (replace each value below)
aws secretsmanager create-secret \
  --name "unilights/config" \
  --region ap-south-1 \
  --secret-string '{
    "SHEET_ID": "YOUR_GOOGLE_SHEET_ID",
    "SHEET_NAME": "Daily Log",
    "TARGET_GROUP_NAME": "YOUR_WHATSAPP_GROUP_NAME",
    "LINK_PAGE_SECRET": "MAKE_UP_A_RANDOM_STRING_HERE",
    "MONGODB_URI": "mongodb+srv://unilights:YOURPASSWORD@unilights-cluster.xxxxx.mongodb.net/whatsapp-bot?retryWrites=true&w=majority",
    "GOOGLE_CREDENTIALS_JSON": "PASTE_OUTPUT_OF_cat_service-account.json_HERE"
  }'
```

> **How to get GOOGLE_CREDENTIALS_JSON**: Run `cat service-account.json | jq -c .` and paste the one-line output.

To update secrets later:
```bash
aws secretsmanager update-secret \
  --secret-id "unilights/config" \
  --region ap-south-1 \
  --secret-string '{ ... updated values ... }'
```

### Step 4.4 — Create ECS Cluster

```bash
aws ecs create-cluster \
  --cluster-name unilights-cluster \
  --region ap-south-1
```

### Step 4.5 — Create IAM Role for ECS Tasks

```bash
# Create task execution role
aws iam create-role \
  --role-name ecsTaskExecutionRole \
  --assume-role-policy-document '{
    "Version": "2012-10-17",
    "Statement": [{
      "Effect": "Allow",
      "Principal": { "Service": "ecs-tasks.amazonaws.com" },
      "Action": "sts:AssumeRole"
    }]
  }'

# Attach managed policies
aws iam attach-role-policy \
  --role-name ecsTaskExecutionRole \
  --policy-arn arn:aws:iam::aws:policy/service-role/AmazonECSTaskExecutionRolePolicy

# Allow reading secrets (replace ACCOUNT_ID and REGION)
aws iam put-role-policy \
  --role-name ecsTaskExecutionRole \
  --policy-name SecretsAccess \
  --policy-document '{
    "Version": "2012-10-17",
    "Statement": [{
      "Effect": "Allow",
      "Action": ["secretsmanager:GetSecretValue"],
      "Resource": "arn:aws:secretsmanager:ap-south-1:ACCOUNT_ID:secret:unilights/config*"
    }]
  }'
```

### Step 4.6 — Create CloudWatch Log Group

```bash
aws logs create-log-group \
  --log-group-name /ecs/unilights-whatsapp-bot \
  --region ap-south-1
```

### Step 4.7 — Create EFS for WhatsApp Session Persistence

> This is critical — without persistent storage, you'll need to re-scan the QR code every restart.

```bash
# Create EFS filesystem
aws efs create-file-system \
  --creation-token unilights-wauth \
  --region ap-south-1 \
  --tags Key=Name,Value=unilights-wauth

# Note the FileSystemId from output (e.g., fs-0abc1234)
# Create a mount target in your default VPC subnet (get subnet IDs first)
aws ec2 describe-subnets --region ap-south-1 --query "Subnets[0].SubnetId" --output text
# Then:
aws efs create-mount-target \
  --file-system-id fs-YOUR_FS_ID \
  --subnet-id subnet-YOUR_SUBNET_ID \
  --region ap-south-1
```

### Step 4.8 — Register ECS Task Definition

Save this to a file called `task-definition.json` in the project folder, replacing ALL placeholders:

```json
{
  "family": "unilights-whatsapp-bot",
  "networkMode": "awsvpc",
  "requiresCompatibilities": ["FARGATE"],
  "cpu": "1024",
  "memory": "2048",
  "executionRoleArn": "arn:aws:iam::ACCOUNT_ID:role/ecsTaskExecutionRole",
  "taskRoleArn": "arn:aws:iam::ACCOUNT_ID:role/ecsTaskExecutionRole",
  "volumes": [
    {
      "name": "wauth-storage",
      "efsVolumeConfiguration": {
        "fileSystemId": "fs-YOUR_FS_ID",
        "rootDirectory": "/",
        "transitEncryption": "ENABLED"
      }
    }
  ],
  "containerDefinitions": [
    {
      "name": "whatsapp-bot",
      "image": "ACCOUNT_ID.dkr.ecr.ap-south-1.amazonaws.com/unilights-whatsapp-bot:latest",
      "portMappings": [
        { "containerPort": 3000, "protocol": "tcp" }
      ],
      "mountPoints": [
        {
          "sourceVolume": "wauth-storage",
          "containerPath": "/app/.wwebjs_auth",
          "readOnly": false
        }
      ],
      "secrets": [
        { "name": "SHEET_ID", "valueFrom": "arn:aws:secretsmanager:ap-south-1:ACCOUNT_ID:secret:unilights/config:SHEET_ID::" },
        { "name": "SHEET_NAME", "valueFrom": "arn:aws:secretsmanager:ap-south-1:ACCOUNT_ID:secret:unilights/config:SHEET_NAME::" },
        { "name": "TARGET_GROUP_NAME", "valueFrom": "arn:aws:secretsmanager:ap-south-1:ACCOUNT_ID:secret:unilights/config:TARGET_GROUP_NAME::" },
        { "name": "LINK_PAGE_SECRET", "valueFrom": "arn:aws:secretsmanager:ap-south-1:ACCOUNT_ID:secret:unilights/config:LINK_PAGE_SECRET::" },
        { "name": "MONGODB_URI", "valueFrom": "arn:aws:secretsmanager:ap-south-1:ACCOUNT_ID:secret:unilights/config:MONGODB_URI::" },
        { "name": "GOOGLE_CREDENTIALS_JSON", "valueFrom": "arn:aws:secretsmanager:ap-south-1:ACCOUNT_ID:secret:unilights/config:GOOGLE_CREDENTIALS_JSON::" }
      ],
      "environment": [
        { "name": "PORT", "value": "3000" },
        { "name": "BACKFILL_ON_STARTUP", "value": "true" },
        { "name": "BACKFILL_LIMIT", "value": "500" }
      ],
      "logConfiguration": {
        "logDriver": "awslogs",
        "options": {
          "awslogs-group": "/ecs/unilights-whatsapp-bot",
          "awslogs-region": "ap-south-1",
          "awslogs-stream-prefix": "ecs"
        }
      },
      "essential": true
    }
  ]
}
```

Register it:
```bash
aws ecs register-task-definition \
  --cli-input-json file://task-definition.json \
  --region ap-south-1
```

### Step 4.9 — Create Security Groups

```bash
# Get default VPC ID
VPC_ID=$(aws ec2 describe-vpcs --region ap-south-1 \
  --filters "Name=isDefault,Values=true" \
  --query "Vpcs[0].VpcId" --output text)

echo "VPC ID: $VPC_ID"

# Create security group for the bot
SG_ID=$(aws ec2 create-security-group \
  --group-name unilights-bot-sg \
  --description "Unilights WhatsApp Bot" \
  --vpc-id $VPC_ID \
  --region ap-south-1 \
  --query GroupId --output text)

echo "Security Group ID: $SG_ID"

# Allow inbound on port 3000 from anywhere (you can restrict this later)
aws ec2 authorize-security-group-ingress \
  --group-id $SG_ID \
  --protocol tcp \
  --port 3000 \
  --cidr 0.0.0.0/0 \
  --region ap-south-1

# Allow all outbound (needed for WhatsApp, MongoDB, Google Sheets)
aws ec2 authorize-security-group-egress \
  --group-id $SG_ID \
  --protocol -1 \
  --port -1 \
  --cidr 0.0.0.0/0 \
  --region ap-south-1 2>/dev/null || true
```

### Step 4.10 — Create ECS Service

```bash
# Get default subnets
SUBNET_IDS=$(aws ec2 describe-subnets \
  --region ap-south-1 \
  --filters "Name=vpc-id,Values=$VPC_ID" \
  --query "Subnets[*].SubnetId" \
  --output text | tr '\t' ',')

echo "Subnets: $SUBNET_IDS"

# Create the ECS service
aws ecs create-service \
  --cluster unilights-cluster \
  --service-name unilights-whatsapp-bot \
  --task-definition unilights-whatsapp-bot \
  --desired-count 1 \
  --launch-type FARGATE \
  --network-configuration "awsvpcConfiguration={subnets=[$SUBNET_IDS],securityGroups=[$SG_ID],assignPublicIp=ENABLED}" \
  --region ap-south-1
```

---

## PART 5 — First Run and WhatsApp Linking

### Step 5.1 — Check the service is running

```bash
aws ecs list-tasks \
  --cluster unilights-cluster \
  --service-name unilights-whatsapp-bot \
  --region ap-south-1
```

Wait 2-3 minutes for the task to start. Then:

```bash
# Get the task's public IP
TASK_ARN=$(aws ecs list-tasks \
  --cluster unilights-cluster \
  --service-name unilights-whatsapp-bot \
  --region ap-south-1 \
  --query "taskArns[0]" --output text)

ENI_ID=$(aws ecs describe-tasks \
  --cluster unilights-cluster \
  --tasks $TASK_ARN \
  --region ap-south-1 \
  --query "tasks[0].attachments[0].details[?name=='networkInterfaceId'].value" \
  --output text)

PUBLIC_IP=$(aws ec2 describe-network-interfaces \
  --network-interface-ids $ENI_ID \
  --region ap-south-1 \
  --query "NetworkInterfaces[0].Association.PublicIp" \
  --output text)

echo "Your bot is at: http://$PUBLIC_IP:3000"
echo "Link page: http://$PUBLIC_IP:3000/link?secret=YOUR_LINK_PAGE_SECRET"
echo "Dashboard: http://$PUBLIC_IP:3000"
```

### Step 5.2 — Link Your WhatsApp

1. Open the link page URL from above in your browser
2. You'll see a QR code
3. On your phone: **WhatsApp → Settings → Linked Devices → Link a Device**
4. Scan the QR code
5. The page will say "✅ WhatsApp is linked!" — click **Open Dashboard**

### Step 5.3 — Verify Everything Works

```bash
# Check health
curl http://$PUBLIC_IP:3000/health
```

Expected response:
```json
{"status":"ok","whatsapp":"ready","mongodb":"connected","timestamp":"..."}
```

Check CloudWatch logs:
```bash
aws logs tail /ecs/unilights-whatsapp-bot --follow --region ap-south-1
```

---

## PART 6 — Access the Unilights Dashboard

Open in browser:
```
http://YOUR_PUBLIC_IP:3000
```

You'll see the **Unilights WhatsApp Web Analyser** dashboard with:
- 📊 Employee sidebar (left panel)
- 📈 Today's stats (Total, Late, WFH, Absent, On-site)
- 💬 Attendance records in WhatsApp-style bubbles
- 📅 Date filter
- 🔄 Auto-refresh every 30 seconds

---

## PART 7 — Set Up a Load Balancer (Optional but recommended)

This gives you a stable URL that doesn't change on container restart.

```bash
# Create ALB
ALB_ARN=$(aws elbv2 create-load-balancer \
  --name unilights-alb \
  --subnets $(echo $SUBNET_IDS | tr ',' ' ') \
  --security-groups $SG_ID \
  --region ap-south-1 \
  --query "LoadBalancers[0].LoadBalancerArn" --output text)

# Create target group
TG_ARN=$(aws elbv2 create-target-group \
  --name unilights-tg \
  --protocol HTTP \
  --port 3000 \
  --vpc-id $VPC_ID \
  --target-type ip \
  --health-check-path /health \
  --region ap-south-1 \
  --query "TargetGroups[0].TargetGroupArn" --output text)

# Create listener
aws elbv2 create-listener \
  --load-balancer-arn $ALB_ARN \
  --protocol HTTP \
  --port 80 \
  --default-actions Type=forward,TargetGroupArn=$TG_ARN \
  --region ap-south-1

# Get the ALB DNS name
aws elbv2 describe-load-balancers \
  --load-balancer-arns $ALB_ARN \
  --region ap-south-1 \
  --query "LoadBalancers[0].DNSName" --output text
```

Then update your ECS service to use the load balancer (re-create the service with `--load-balancers` flag).

---

## PART 8 — Deploy Updates (Every time you change code)

```bash
cd /Users/roshankumarnayak/Documents/projects/whatsapp-bot

# 1. Build and push new image
docker build -t unilights-whatsapp-bot . && \
docker tag unilights-whatsapp-bot:latest \
  ACCOUNT_ID.dkr.ecr.ap-south-1.amazonaws.com/unilights-whatsapp-bot:latest && \
docker push \
  ACCOUNT_ID.dkr.ecr.ap-south-1.amazonaws.com/unilights-whatsapp-bot:latest

# 2. Force ECS to deploy the new image
aws ecs update-service \
  --cluster unilights-cluster \
  --service unilights-whatsapp-bot \
  --force-new-deployment \
  --region ap-south-1
```

> ⚠️ After an update, you may need to re-scan the QR code if the WhatsApp session was lost. Check `/link?secret=...` page.

---

## PART 9 — Test Locally First (Before AWS)

```bash
cd /Users/roshankumarnayak/Documents/projects/whatsapp-bot

# Copy .env.example and fill in your values
cp .env.example .env
# Edit .env: add SHEET_ID, TARGET_GROUP_NAME, MONGODB_URI, etc.

# Run locally
npm start
```

Then open http://localhost:3000 for the dashboard and http://localhost:3000/link for QR.

---

## Quick Reference — Key URLs

| URL | Purpose |
|-----|---------|
| `http://YOUR_IP:3000` | Unilights Dashboard |
| `http://YOUR_IP:3000/link?secret=YOUR_SECRET` | WhatsApp QR linking |
| `http://YOUR_IP:3000/health` | Health check (JSON) |
| `http://YOUR_IP:3000/api/employees` | Employee list API |
| `http://YOUR_IP:3000/api/stats?date=2024-01-15` | Stats API |
| `http://YOUR_IP:3000/api/attendance?date=2024-01-15&phone=xxx` | Records API |

## Quick Reference — Useful Commands

```bash
# View logs
aws logs tail /ecs/unilights-whatsapp-bot --follow --region ap-south-1

# Restart the service (re-deploys with same image)
aws ecs update-service --cluster unilights-cluster --service unilights-whatsapp-bot --force-new-deployment --region ap-south-1

# Stop the service (save costs when not in use)
aws ecs update-service --cluster unilights-cluster --service unilights-whatsapp-bot --desired-count 0 --region ap-south-1

# Start it again
aws ecs update-service --cluster unilights-cluster --service unilights-whatsapp-bot --desired-count 1 --region ap-south-1
```

---

## Estimated Monthly AWS Cost

| Service | Spec | Cost |
|---------|------|------|
| ECS Fargate | 1 vCPU + 2GB RAM, always-on | ~$35 |
| EFS (session storage) | 1 GB | ~$0.30 |
| ECR | Docker image storage | ~$1 |
| CloudWatch Logs | ~5 GB/month | ~$2 |
| MongoDB Atlas M0 | Free tier | $0 |
| **Total** | | **~$38/month** |

> M0 (free) Atlas is fine for this use case. Upgrade to M10 ($57/month) only if you need backups or >512MB data.
