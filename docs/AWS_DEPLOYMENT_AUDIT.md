# AWS Deployment & Free Plan Audit — CloudDesk ITSM

**Audit Date:** 2027-01-01 (initial 17:20 IST; re-verified 17:25 IST — blocker unchanged)  
**CLI Profile:** `clouddesk-itsm` (temporary browser-based `aws login` credentials; no static access keys created)  
**AWS Project Name:** `IT SERVICE DESK`  
**Selected Region:** `ap-southeast-2` (Sydney) — confirmed `ENABLED_BY_DEFAULT`  
**AWS Experience:** New AWS experience (managed SCPs/RCPs, single-Region project)  
**Sensitive Identifiers:** Project ID redacted as `<REDACTED_PROJECT_ID>` throughout this document.

> [!CAUTION]
> **DEPLOYMENT STATUS: BLOCKED (NO AWS RESOURCES CREATED)**  
> Every infrastructure service tested (`EC2`, `VPC`, `RDS`, `S3`, `SNS`, `CloudWatch`, `CloudWatch Logs`, `CloudFront`, `Route 53`, `ACM`, `Lightsail`, `Lambda`, `DynamoDB`, `Amplify`, `Elastic Beanstalk`, `ECS`, `SSM`, `SES`, `SQS`, `KMS`, `Secrets Manager`) is currently returning **`OptInRequired`**, **`NotSignedUp`**, **`SubscriptionRequiredException`**, or **`UnauthorizedException`**. AWS Amplify returned the clearest root-cause message: *"Please complete sign-up for your AWS Account and ensure a payment method has been added."* No resources were created, no plan was upgraded, and no Advanced Features were enabled.

---

## 1. Project & Authentication Verification

| Check | Status | Verified Result |
| :--- | :--- | :--- |
| AWS CLI installed | **PASS** | `aws-cli/2.44.11 Python/3.14.11 Windows/11 script-exe/AMD64` (`C:\Users\YASH\AppData\Local\Programs\Amazon\AWSCLIV2`) |
| Browser authentication | **PASS** | `aws login --region ap-southeast-2 --profile clouddesk-itsm` exited `0` (temporary credentials; valid 12h, renewable 90d) |
| `sts get-caller-identity` | **PASS** | Assumed role: `arn:aws:sts::<REDACTED_PROJECT_ID>:assumed-role/AccountFullAccessRole/<SESSION_ID>` |
| Default Region | **PASS** | `ap-southeast-2` (`RegionOptStatus: ENABLED_BY_DEFAULT` via `aws account list-regions`) |
| Static access keys created | **NONE** | Zero IAM users or permanent access keys created |
| Plan / Advanced Features altered | **NONE** | Strictly read-only audit commands executed |
| Agent Toolkit remote catalog | **PASS** | `aws agent-toolkit list-available-skills --region us-east-1` returned **139 skills** |

---

## 2. Plan State, Credits & Budget Inspection

### `aws freetier get-account-plan-state` (checked in both `ap-southeast-2` and `us-east-1`)

```json
{
  "accountId": "<REDACTED_PROJECT_ID>",
  "accountPlanType": "PAID",
  "accountPlanStatus": "NOT_STARTED",
  "accountPlanRemainingCredits": {
    "amount": 100.0,
    "unit": "USD"
  },
  "accountPlanExpirationDate": "2027-07-01T11:50:29Z"
}
```

> [!WARNING]
> **Plan-State Discrepancy Requires User Verification in AWS Settings**  
> You reported being on the **Free Plan** with **$20 USD** displayed credits, whereas `aws freetier get-account-plan-state` currently returns:
> - `accountPlanType`: `"PAID"`
> - `accountPlanStatus`: `"NOT_STARTED"` (not `"ACTIVE"`)
> - `accountPlanRemainingCredits`: **`$100.00 USD`**
> - `accountPlanExpirationDate`: **`2027-07-01`** (6 months from `2027-01-01`)
>
> Do **not** run any plan-upgrade command or click **Upgrade to Paid Plan**. Check your current plan and sign-up status in **[AWS Settings](https://settings.aws.com/)** > Billing / Project Overview first.

### Free Tier Onboarding Activities (`aws freetier list-account-activities`)

| Activity | Reward | Status |
| :--- | :--- | :--- |
| Set up a cost budget using AWS Budgets | `$20.00 USD` | **`COMPLETED`** |
| Launch an instance using EC2 | `$20.00 USD` | `NOT_STARTED` |
| Create an Aurora or RDS database | `$20.00 USD` | `NOT_STARTED` |
| Create a web app using AWS Lambda | `$20.00 USD` | `NOT_STARTED` |
| Deploy a full-stack web app with AWS Amplify | `$20.00 USD` | `NOT_STARTED` |
| Create your first Amazon DynamoDB table | `$20.00 USD` | `NOT_STARTED` |
| Use a foundation model in the Amazon Bedrock playground | `$20.00 USD` | `NOT_STARTED` |

*Note: `$20.00 USD` matches the completed AWS Budgets activity reward; `$100.00 USD` appears as `accountPlanRemainingCredits` from the API (typically the base new-customer credit allocation). Confirm exact credit balance and plan type in AWS Settings before deploying.*

### Existing Budgets & Free Tier Usage

- **`aws budgets describe-budgets`:** **1 budget found**
  - Name: `CloudDesk-ITSM-Budget`
  - Type: `COST` (`UnblendedCost`), Period: `MONTHLY` (started `2027-01-01`)
  - Limit: **`$10.00 USD / month`**
  - Actual Spend: **`$0.00 USD`**
  - Health Status: `HEALTHY`
- **`aws freetier get-free-tier-usage`:** Empty (`[]`) — zero active Free Tier resource usage.

---

## 3. Live Service Availability Audit (`ap-southeast-2` & Global)

### A. Accessible Services (Control Plane Only)

| Service | API Checked | Result |
| :--- | :--- | :--- |
| AWS STS | `get-caller-identity` | **Accessible** (`AccountFullAccessRole`) |
| AWS Account | `list-regions` | **Accessible** (`ap-southeast-2` = `ENABLED_BY_DEFAULT`) |
| AWS IAM | `list-roles`, `list-instance-profiles` | **Accessible** (13 AWS/managed roles; `0` instance profiles) |
| AWS Free Tier | `get-account-plan-state`, `list-account-activities`, `get-free-tier-usage` | **Accessible** |
| AWS Budgets | `describe-budgets` | **Accessible** (`CloudDesk-ITSM-Budget`, `$10/mo`) |
| AWS Agent Toolkit | `list-available-skills` (`us-east-1`) | **Accessible** (139 skills) |

Existing IAM roles observed (AWS-managed / pre-provisioned; do not modify):  
`AccountFullAccessRole`, `AWSManagedAccountManagementAccessRole`, `AWSManagedAdvancedFeaturesActivationRole`, `AWSReservedSSM_DefaultHostManagement_ap-southeast-2`, `AWSServiceRoleForAwsUserNotifications`, `AWSServiceRoleForBudgetsSpendLimitMember`, `AWSServiceRoleForComputeOptimizer`, `AWSServiceRoleForCostOptimizationHub`, `AWSServiceRoleForIAMRoleManager`, `AWSServiceRoleForNotificationsContactAssociations`, `AWSServiceRoleForOrganizations`, `AWSServiceRoleForSupport`, `AWSServiceRoleForTrustedAdvisor`.

### B. Currently Blocked Infrastructure Services

| Service | Operation(s) Tested | Live Error Code | Details |
| :--- | :--- | :--- | :--- |
| **Amazon EC2 & VPC** | `DescribeAvailabilityZones`, `DescribeVpcs`, `DescribeSubnets`, `DescribeInstances`, `DescribeAddresses`, `DescribeInstanceTypes` (`ap-southeast-2`), `DescribeRegions` (`us-east-1`) | `OptInRequired` | `You are not subscribed to this service.` |
| **Amazon RDS** | `DescribeDBInstances`, `DescribeDBEngineVersions`, `DescribeOrderableDBInstanceOptions` | `OptInRequired` | `The AWS Access Key Id needs a subscription for the service` |
| **Amazon S3** | `ListBuckets` (`ap-southeast-2` & `us-east-1`) | `NotSignedUp` | `Your account is not signed up for the S3 service.` |
| **Amazon SNS** | `ListTopics` | `OptInRequired` | `The AWS Access Key Id needs a subscription for the service` |
| **CloudWatch Logs** | `DescribeLogGroups` | `SubscriptionRequiredException` | `The AWS Access Key Id needs a subscription for the service` |
| **CloudWatch Alarms** | `DescribeAlarms` | `OptInRequired` | `The AWS Access Key Id needs a subscription for the service` |
| **Amazon CloudFront** | `ListDistributions` | `OptInRequired` | `The AWS Access Key Id needs a subscription for the service` |
| **Amazon Route 53** | `ListHostedZones` | `OptInRequired` | `The AWS Access Key Id needs a subscription for the service` |
| **AWS ACM** | `ListCertificates` | `SubscriptionRequiredException` | `The AWS Access Key Id needs a subscription for the service` |
| **Amazon Lightsail** | `GetInstances` | `SubscriptionRequiredException` | `The AWS Access Key Id needs a subscription for the service` |
| **AWS Lambda** | `ListFunctions` | `SubscriptionRequiredException` | `The AWS Access Key Id needs a subscription for the service` |
| **Amazon DynamoDB** | `ListTables` | `SubscriptionRequiredException` | `The AWS Access Key Id needs a subscription for the service` |
| **AWS Amplify** | `ListApps` | `UnauthorizedException` | **`Please complete sign-up for your AWS Account and ensure a payment method has been added.`** |
| **Elastic Beanstalk** | `DescribeEnvironments` | `OptInRequired` | `The AWS Access Key Id needs a subscription for the service` |
| **Amazon ECS** | `ListClusters` | `SubscriptionRequiredException` | `The AWS Access Key Id needs a subscription for the service` |
| **AWS Systems Manager** | `DescribeInstanceInformation` | `SubscriptionRequiredException` | `The AWS Access Key Id needs a subscription for the service` |
| **Amazon SES** | `ListIdentities` | `OptInRequired` | `The AWS Access Key Id needs a subscription for the service` |
| **Amazon SQS** | `ListQueues` | `OptInRequired` | `The AWS Access Key Id needs a subscription for the service` |
| **AWS KMS** | `ListKeys` | `SubscriptionRequiredException` | `The AWS Access Key Id needs a subscription for the service` |
| **AWS Secrets Manager** | `ListSecrets` | `SubscriptionRequiredException` | `The AWS Access Key Id needs a subscription for the service` |

*Root cause diagnosis:* Because `ap-southeast-2` is `ENABLED_BY_DEFAULT` (and `us-east-1` fails identically), this is **not** an opt-in Region error. It is an **incomplete project sign-up / payment method verification / new-project activation state**, confirmed by both `accountPlanStatus: "NOT_STARTED"` and Amplify's explicit error message. Because the project budget `CloudDesk-ITSM-Budget` was only created earlier today (`2027-01-01T11:31+05:30`), activation may also still be propagating after payment/identity verification completes.

---

## 4. Official Free Tier Policy Reference (New AWS Experience)

Per official AWS documentation ([Supported services for Sign up for AWS (new)](https://docs.aws.amazon.com/accounts/latest/reference/supported-services-sign-up-new.html) and [SCPs & RCPs for projects](https://docs.aws.amazon.com/accounts/latest/reference/scps-and-rcps-for-projects.html)):

### Eligible in the Free Tier (once sign-up activation completes)
- **Amazon EC2 & EBS & VPC** (blocked: Capacity Blocks, Spot Instances, Dedicated Hosts, Reserved Instances, Savings Plans, Transit Gateway, Client VPN, Site-to-Site VPN)
- **Amazon RDS** (blocked: `PurchaseReservedDBInstancesOffering`, cross-Region replication/snapshots)
- **Amazon S3** (blocked: S3 Access Grants, cross-Region replication)
- **Amazon SNS**
- **Amazon CloudWatch & CloudWatch Logs**
- **AWS IAM** (service roles & EC2 instance profiles allowed; blocked: `managed/*` roles, Groups, LoginProfiles, Account Alias, Organizations, SAML, Server Certificates)
- **Amazon CloudFront** (blocked: Lambda@Edge, Savings Plans; global CloudFront control plane allowed in `us-east-1`)
- **AWS Certificate Manager (ACM)** (exportable public certificates not supported)
- **Amazon Lightsail**, **AWS Systems Manager**, **AWS Budgets**, **AWS Cost Explorer**

### Explicitly Excluded / Restricted for This Project
- **All multi-Region / cross-Region features** (every Regional resource must stay in `ap-southeast-2`)
- **AWS Marketplace** restricted to Bedrock and Free only (no paid Marketplace AMIs or products)
- **Paid Plan–only services:** DocumentDB, EMR, Kinesis, MSK, MemoryDB, Neptune, Redshift, Textract, Transcribe, Translate, Firewall Manager, Network Firewall, Storage Gateway, S3 Glacier Deep Archive, etc.
- **Unsupported without Advanced Features:** GuardDuty, Security Hub, Macie, Transit Gateway, Site-to-Site VPN, Client VPN, Organizations, Control Tower, DMS, IAM Identity Center, etc.

---

## 5. Missing Permissions / Pre-Verification Gaps

The following items **cannot** be verified until AWS completes project activation:
1. Actual `ap-southeast-2` Availability Zones (needed for VPC & RDS DB subnet group).
2. Whether `t3.micro`, `t3.small`, `t2.micro`, or `t4g.micro` EC2 instances are Free-Tier eligible in `ap-southeast-2`.
3. Available Amazon RDS MySQL `8.0.x` / `8.4.x` versions (local DB runs **MySQL `8.0.44`**) and `db.t3.micro` / `db.t4g.micro` + `20 GB gp3` orderability.
4. Exact Ubuntu 24.04 LTS AMI ID in `ap-southeast-2`.
5. Exact `ap-southeast-2` Public IPv4, CloudFront egress, and CloudWatch Logs ingest SKU quotes via the Pricing API (EC2, EBS `gp3`, RDS instances, RDS `gp3` storage, S3 Standard, and SNS Tier 1 rates were verified below and in [AWS_COST_ESTIMATE.md](AWS_COST_ESTIMATE.md)).
6. Whether `iam:CreateRole`, `iam:PutRolePolicy`, `iam:CreateInstanceProfile`, and `iam:AddRoleToInstanceProfile` succeed under the managed SCP (expected allowed per `FreeTierSCP`, must verify before `terraform apply`).

---

## 6. Deployment Feasibility & Local Project Readiness

From Phase 1 inspection of [J:\Cloud-Based IT Service Desk](file:///J:/Cloud-Based%20IT%20Service%20Desk):
- **Database:** Local MySQL `8.0.44` (`it_service_desk`), **29 tables**, **1,696.0 KB** (~1.66 MB), all 4 migrations (`001`–`004`) applied; `ticket_attachments` has **0 rows** and no `backend/storage/` directory exists yet.
- **Baseline quality:** `npm run lint` passed (0 errors, 3 React Fast Refresh warnings), `npm run build` passed (`dist/` ~1.0 MB JS bundle), `npm test` passed (Backend: 45 passed / 10 skipped; Frontend: 25 passed).
- **Local tools:** `node` v24.11.1, `npm` 11.18.0, `mysql` / `mysqldump` 8.0.44, `aws` 2.44.11, `uv`. Missing locally: `terraform` (can be installed before Phase 6/8), `nginx` (only needed on EC2).
- **Issues to fix in deployment config (do not break local dev):**
  1. `backend/.env` uses `S3_ENABLED`, `S3_BUCKET_NAME`, `SNS_ENABLED`, `SNS_TICKET_TOPIC_ARN` — whereas [env.js](file:///J:/Cloud-Based%20IT%20Service%20Desk/backend/src/config/env.js) requires `AWS_S3_ENABLED`, `AWS_S3_BUCKET`, `AWS_SNS_ENABLED`, `AWS_SNS_TOPIC_ARN`, `AWS_SNS_CRITICAL_TOPIC_ARN`.
  2. `AWS_REGION` defaults to `ap-south-1` — production `.env` must use **`ap-southeast-2`**.
  3. `NODE_ENV=production` enforces `COOKIE_SECURE=true` and non-empty `DB_PASSWORD` — **HTTPS is mandatory** for login and refresh-token cookies.
  4. SNS publishing requires **both** `AWS_SNS_ENABLED=true` **and** database setting `sns_notifications_enabled = true`.
  5. `README.md` still mentions 16 tables instead of 29.
  6. No `.git` repository is initialized locally yet.

---

## 7. Cost & Credit Assessment (Live `ap-southeast-2` Pricing API Rates)

On-Demand rates retrieved directly from **`aws pricing get-products`** (publication date **`2026-12-29`**; 730 hours/month used for monthly projections, **before** any Free Tier usage waivers or promotional credits):

| Resource (`ap-southeast-2`, On-Demand) | Unit Rate (USD) | Monthly Projection (730 hrs) |
| :--- | :--- | :--- |
| EC2 `t4g.micro` (Linux, ARM64, 2 vCPU, 1 GiB) | `$0.0106 / hr` | **`$7.74 / mo`** |
| EC2 `t3.micro` (Linux, x86_64, 2 vCPU, 1 GiB) | `$0.0132 / hr` | **`$9.64 / mo`** |
| EC2 `t2.micro` (Linux, x86_64, 1 vCPU, 1 GiB) | `$0.0146 / hr` | **`$10.66 / mo`** |
| EC2 `t4g.small` (Linux, ARM64, 2 vCPU, 2 GiB) | `$0.0212 / hr` | **`$15.48 / mo`** |
| EC2 `t3.small` (Linux, x86_64, 2 vCPU, 2 GiB) | `$0.0264 / hr` | **`$19.27 / mo`** |
| EBS `gp3` storage (Single-AZ) | `$0.096 / GB-mo` | **`$1.92 / mo`** (20 GB) / **`$2.88 / mo`** (30 GB) |
| RDS MySQL `db.t4g.micro` (Single-AZ) | `$0.0250 / hr` | **`$18.25 / mo`** (+ storage) |
| RDS MySQL `db.t3.micro` (Single-AZ) | `$0.0260 / hr` | **`$18.98 / mo`** (compute only) |
| RDS MySQL `gp3` storage (Single-AZ) | `$0.138 / GB-mo` | **`$2.76 / mo`** (20 GB) |
| Amazon S3 Standard (first 50 TB) | `$0.025 / GB-mo` | **`$0.03 / mo`** (1 GB) |
| Amazon SNS API Requests (first 1,000,000/mo) | `$0.00 / req` | **`$0.00 / mo`** |

> [!NOTE]
> Full architecture breakdown and unverified SKU notes (Public IPv4, CloudFront egress, CloudWatch Logs ingest) are maintained in [AWS_COST_ESTIMATE.md](AWS_COST_ESTIMATE.md). Under the new AWS experience Free Plan, eligible credits/waivers apply before any spend limit; always confirm in AWS Settings.

### Architecture Cost Comparison vs `$10/mo` Budget (`CloudDesk-ITSM-Budget`)

| Component | Option A: Target Architecture (EC2 + RDS) | Option B: Single-EC2 Credit-Saver |
| :--- | :--- | :--- |
| Compute (`730 hrs`) | `t4g.micro` `$7.74/mo` or `t3.micro` `$9.64/mo` (+ 2 GB swap) | `t4g.micro` `$7.74/mo` or `t3.micro` `$9.64/mo` |
| EBS `gp3` (20 GB) | `$1.92/mo` | `$1.92/mo` |
| Database | RDS MySQL `db.t4g.micro` `$18.25/mo` or `db.t3.micro` `$18.98/mo` (+ RDS storage, unverified via API) | Local MySQL 8.0 on EC2 EBS (`$0` extra instance; automated encrypted `mysqldump` to private S3) |
| S3 (private attachments) | Standard, Block Public Access, SSE-S3 AES256 (negligible at `< 1 GB`) | Same |
| SNS (email notifications) | 2 standard topics (`$0` within Always Free allowance) | Same |
| CloudWatch Logs & Alarms | 14-day retention, `< 5 GB` ingest, `< 10` alarms (`$0` within Always Free allowance) | Same |
| HTTPS / TLS | CloudFront (Free Tier allowance, HTTPS termination without buying a domain) *or* Let's Encrypt on a user-owned domain | Same |
| **Excluded (Cost Protection)** | **No NAT Gateway**, **No ALB**, **No Multi-AZ RDS**, **No Reserved/Savings Plans**, **No Paid Marketplace** | Same |
| **Verified Base Compute + DB + EBS** | **`$30.70/mo`** (`t4g.micro` + `db.t4g.micro` + 20 GB EBS + 20 GB RDS `gp3` + 1 GB S3) or **`$33.33/mo`** (`t3.micro` + `db.t3.micro` + same) *excl. IPv4/egress* — **exceeds `$10/mo` budget if billed against credits** | **`$9.69/mo`** (`t4g.micro` + 20 GB EBS + 1 GB S3) or **`$11.59/mo`** (`t3.micro` + same) *excl. IPv4/egress* — **best fit for `$10/mo` budget** |

---

## 8. Recommended Architecture & Alternatives (Post-Activation)

### Recommended Architecture (Once Activation Completes)
- **Option A — Full Managed Architecture** *(matches target requirements; best if credits are `$100` and short-term academic/demo runtime or `terraform destroy` after verification)*:
  - Custom VPC (`10.0.0.0/16`) in `ap-southeast-2` — **no NAT Gateway**
  - Public subnet A (`10.0.1.0/24`) → EC2 (`t3.micro` or `t4g.micro`, Ubuntu 24.04 LTS, Nginx + Node.js 20/22/24 + PM2 + CloudWatch Agent + IAM Instance Profile + IMDSv2 required)
  - Private DB subnets A & B (`10.0.10.0/24`, `10.0.20.0/24`) → RDS MySQL 8.0 (`db.t3.micro` or `db.t4g.micro`, `publicly_accessible = false`, encrypted `20 GB gp3`, `DB_SSL=true`, SG allows TCP `3306` from `sg-app` **only**)
  - Private S3 bucket (`AES256`, Block Public Access ON, versioning ON, HTTPS-only bucket policy)
  - 2 SNS topics (`ticket-notifications`, `infra-critical-alerts`) with manual email confirmation
  - CloudWatch log groups (14-day retention) + alarms routed to `infra-critical-alerts`
  - **HTTPS without purchasing a domain:** CloudFront distribution (originating at EC2 via restricted origin header / prefix list, serving `https://<dist>.cloudfront.net` so `COOKIE_SECURE=true` works natively!) — *or* Let's Encrypt if you provide a domain.
  - Remote admin via **AWS Systems Manager Session Manager** (avoids opening SSH port `22` to the internet altogether!).

- **Option B — Single-EC2 Credit-Saver Alternative** *(best if remaining credits are `$20` or you want to stay inside `$10/mo` budget)*:
  - Same VPC, EC2, S3, SNS, CloudWatch, IAM Instance Profile, CloudFront HTTPS — **except** MySQL 8.0 runs locally on `127.0.0.1:3306` (zero internet exposure) with encrypted daily `mysqldump` backups pushed to a private S3 prefix (`backups/mysql/`).
  - Avoids RDS instance charges entirely while preserving 100% of MySQL 8.0.44 compatibility and all 29 tables.

- **Important Free Plan Reminder:** Never activate Advanced Features or upgrade to a Paid Plan without explicit approval. Always keep `CloudDesk-ITSM-Budget` active and run `terraform destroy` when evaluation concludes if you want zero ongoing spend.

---

## 9. Required Next Steps to Unblock Phase 4–8

1. Open **[AWS Settings](https://settings.aws.com/)** in your browser (sign in to the **`IT SERVICE DESK`** project, Region **`ap-southeast-2`**):
   - Check for any banner asking to **complete sign-up**, **verify identity/phone**, or **confirm a payment method** (this is what AWS Amplify reported — completing verification does *not* require upgrading to a Paid Plan if you keep your Free Plan selection).
   - Check **Billing / Credits** and confirm:
     1. Your actual plan type (Free Plan vs Paid Plan — note the CLI returned `"accountPlanType": "PAID", "accountPlanStatus": "NOT_STARTED"`!).
     2. Your actual remaining credit balance (`$20 USD` vs `$100 USD`).
     3. Whether a spend limit is set (`CloudDesk-ITSM-Budget` is `$10/mo`).
   - Do **not** click **Upgrade to Paid Plan** or **Activate Advanced Features**.
2. If sign-up and payment verification are already complete and it has been **less than 24 hours** since project creation (`2027-01-01`), wait for AWS backend activation propagation (up to 24 hours). If it exceeds 24 hours, open a free **Account & Billing Support** case in AWS Support Center for `OptInRequired` / `NotSignedUp`.
3. Reply once verified (and tell me which architecture you prefer — **Option A: EC2 + RDS** or **Option B: Single-EC2 + MySQL + S3/SNS/CW** — and whether you have a custom domain or want CloudFront HTTPS). I will immediately re-run the read-only audit to confirm live service access, verify exact `ap-southeast-2` pricing & orderability, prepare the `infrastructure/` Terraform codebase, and ask for explicit approval before provisioning anything.

### Pending Agent Toolkit Setup Items (from `setup.md`)
- `setup.md` Step 6 (`aws agent-toolkit list-available-skills`) **already passed** (139 skills).
- `setup.md` **Step 5** (`aws configure agent-toolkit --yes --region us-east-1 --profile clouddesk-itsm`) is an interactive wizard that updates AI tool MCP configs (remember to add `AWS_MCP_PROXY_PROFILES=clouddesk-itsm` afterwards). It has **not** been run yet so I don't modify your global MCP config unexpectedly.
- `setup.md` **Step 7** (add `aws-starter-rules.md` to `AGENTS.md` / `GEMINI.md`) has **not** been written yet — let me know if you want me to complete Steps 5 & 7 as well.
