# CloudDesk ITSM — Infrastructure as Code (`infrastructure/`)

> **Status:** Prepared locally for review. **No `terraform apply` has been run** and **no AWS resources exist yet** because the `IT SERVICE DESK` project currently returns `OptInRequired` / `NotSignedUp` / `SubscriptionRequiredException` / `UnauthorizedException`.

## Layout

- `terraform/versions.tf` — Terraform & AWS provider pinned to `~> 5.80` with `default_tags`
- `terraform/variables.tf` — Input variables with cost-safe and single-Region (`ap-southeast-2`) validations
- `terraform/locals.tf` — Naming, architecture detection (`arm64`/`x86_64`), log group paths, common tags
- `terraform/main.tf` — Composes modular infrastructure (zero circular dependencies)
- `terraform/outputs.tf` — Non-secret outputs including SSM Session Manager connect command
- `terraform/terraform.tfvars.example` — Template (copy to gitignored `terraform.tfvars`)
- `terraform/modules/`
  - `network/` — VPC, IGW, 1 public subnet, optional 2 private DB subnets, least-privilege SGs (**no NAT Gateway**, **no `0.0.0.0/0` SSH**)
  - `iam/` — EC2 IAM Role + Instance Profile (SSM Core + scoped S3 prefix + scoped SNS + scoped CloudWatch Logs)
  - `storage/` — Private S3 bucket (`BucketOwnerEnforced`, Block Public Access ON, SSE-S3 `AES256`, versioning, lifecycle, deny-HTTP & deny-unencrypted policy)
  - `notifications/` — Optional 2 SNS topics (`enable_sns = false` by default)
  - `monitoring/` — 14-day CloudWatch Log Groups + basic alarms (stays within Always Free 10-alarm limit)
  - `compute/` — Ubuntu 24.04 LTS EC2 (`t4g.micro` default, IMDSv2 required, encrypted 20 GB `gp3`, 2 GB swap, optional loopback-only MySQL 8.0)
  - `database/` — Optional private RDS MySQL 8.0 (`enable_rds = false` by default; `publicly_accessible = false`, encrypted `gp3`, max autoscaling disabled)
  - `cdn_tls/` — Optional CloudFront HTTPS front door (`*.cloudfront.net`, `/api/*` uncached with full auth/cookie forwarding, `X-Origin-Verify` secret header)

## Validation Workflow (Run Only After Project Activation)

```powershell
cd "J:\Cloud-Based IT Service Desk\infrastructure\terraform"
Copy-Item terraform.tfvars.example terraform.tfvars
terraform init
terraform fmt -check -recursive
terraform validate
terraform plan -out=tfplan
```

**Do NOT run `terraform apply` until you have reviewed `tfplan`, confirmed live Free Plan eligibility, verified costs against your budget, and given explicit approval.**
