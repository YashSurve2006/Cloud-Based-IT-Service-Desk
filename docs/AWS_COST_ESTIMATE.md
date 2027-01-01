# CloudDesk ITSM — AWS Cost Estimate (`ap-southeast-2` / Sydney)

**Pricing Source:** Live `aws pricing get-products` API (publication date **`2026-12-29`**, queried `2027-01-01`).  
**Hours per Month Used:** `730 hrs` (continuous 24×7 runtime).  
**Important:** `CloudDesk-ITSM-Budget` (**`$10.00 USD / month`**) is an **alert budget, NOT a hard spending cap**. On-Demand rates below are shown **before** any Free Tier usage waivers or promotional credits (`$20` displayed / `$100` returned by `get-account-plan-state`).

---

## 1. Verified Live `ap-southeast-2` On-Demand Unit Rates

| Service / SKU | Unit Rate (USD) | Monthly Cost (730 hrs / example size) | Source |
| :--- | :--- | :--- | :--- |
| EC2 `t4g.micro` (Linux, ARM64, 2 vCPU, 1 GiB) | `$0.0106 / hr` | **`$7.74 / mo`** | Pricing API |
| EC2 `t3.micro` (Linux, x86_64, 2 vCPU, 1 GiB) | `$0.0132 / hr` | **`$9.64 / mo`** | Pricing API |
| EC2 `t2.micro` (Linux, x86_64, 1 vCPU, 1 GiB) | `$0.0146 / hr` | **`$10.66 / mo`** | Pricing API |
| EC2 `t4g.small` (Linux, ARM64, 2 vCPU, 2 GiB) | `$0.0212 / hr` | **`$15.48 / mo`** | Pricing API |
| EC2 `t3.small` (Linux, x86_64, 2 vCPU, 2 GiB) | `$0.0264 / hr` | **`$19.27 / mo`** | Pricing API |
| EBS `gp3` Single-AZ (EC2 root volume) | `$0.096 / GB-mo` | **`$1.92 / mo`** (20 GB) / **`$2.88 / mo`** (30 GB) | Pricing API |
| RDS MySQL `db.t4g.micro` (Single-AZ) | `$0.0250 / hr` | **`$18.25 / mo`** (compute only) | Pricing API |
| RDS MySQL `db.t3.micro` (Single-AZ) | `$0.0260 / hr` | **`$18.98 / mo`** (compute only) | Pricing API |
| RDS MySQL `gp3` Storage (Single-AZ) | `$0.138 / GB-mo` | **`$2.76 / mo`** (20 GB) | Pricing API |
| Amazon S3 Standard (first 50 TB) | `$0.025 / GB-mo` | **`$0.03 / mo`** (1 GB) | Pricing API |
| Amazon SNS API Requests (first 1,000,000/mo) | `$0.00 / req` | **`$0.00 / mo`** (≤ 1M requests; `$0.50/M` after) | Pricing API |
| Public IPv4 in-use address | *Not returned by API filter* | **Check Billing/Calculator before apply** | Unverified via API |
| CloudFront HTTPS / Data Transfer Out | *Not returned by API filter* | **Check Free Tier allowance & Pricing Calculator** | Unverified via API |
| CloudWatch Logs Standard Ingest / Storage | *Not returned by API filter* | **Low/minimal at 14-day retention** | Unverified via API |

---

## 2. Architecture Comparison

### Option B — Recommended Default (`enable_rds = false`: Single-EC2 + Local MySQL 8.0)

| Component | Configuration | Verified Base Monthly Rate |
| :--- | :--- | :--- |
| EC2 Compute | 1× `t4g.micro` (ARM64, 1 GiB + 2 GiB swap) | `$7.74` |
| EBS Root Volume | `20 GB gp3` encrypted | `$1.92` |
| MySQL 8.0 Database | Local `mysql-server` bound to `127.0.0.1:3306` | `$0.00` extra |
| S3 Bucket (private) | Attachments + 30-day DB backup lifecycle (`< 1 GB`) | `~$0.03` |
| SNS (`enable_sns = false` default) | Optional; 2 standard topics when enabled | `$0.00` (≤ 1M reqs) |
| CloudWatch | 2 log groups (14-day retention) + 2 basic alarms | `$0.00` within Always Free |
| CloudFront HTTPS | `PriceClass_200`, `*.cloudfront.net` | Verify Free Tier / traffic |
| Public IPv4 on EC2 | 1 dynamic public IPv4 (no extra unused EIPs) | *Unverified via API* |
| **Verified Subtotal** | **Compute + EBS + S3** | **`$9.69 / mo`** *(excl. IPv4/egress)* |

*Note: Switching `ec2_instance_type = "t3.micro"` raises the verified subtotal to **`$11.59 / mo`**.*

### Option A — Full Managed Database (`enable_rds = true`: EC2 + Private RDS MySQL 8.0)

| Component | Configuration | Verified Base Monthly Rate |
| :--- | :--- | :--- |
| EC2 Compute + 20 GB EBS | `t4g.micro` + `20 GB gp3` | `$9.66` |
| RDS MySQL Instance | `db.t4g.micro` Single-AZ | `$18.25` |
| RDS Storage | `20 GB gp3` encrypted, autoscaling disabled | `$2.76` |
| S3 + SNS + CloudWatch | Same as Option B | `~$0.03` |
| **Verified Subtotal** | **Compute + EBS + RDS + S3** | **`$30.70 / mo`** *(excl. IPv4/egress)* |

*Note: Using `t3.micro` + `db.t3.micro` raises the verified subtotal to **`$33.33 / mo`**.*

---

## 3. Explicitly Excluded Cost Drivers

- **NAT Gateway:** Excluded (saves significant idle hourly + per-GB charges).
- **Application Load Balancer (ALB):** Excluded.
- **Multi-AZ RDS & Read Replicas:** Excluded.
- **RDS Storage Autoscaling:** Disabled (`max_allocated_storage = allocated_storage_gb`).
- **Detailed EC2 1-min Monitoring:** Disabled (`monitoring = false`; basic 5-min free metrics used).
- **Reserved Instances / Savings Plans / Spot / Dedicated Hosts:** Excluded & blocked by Free Tier SCP.
- **Paid AWS Marketplace Products:** Excluded (official Canonical free Ubuntu 24.04 AMI used).
- **Cross-Region Traffic / Replication:** Excluded (all Regional resources pinned to `ap-southeast-2`).

---

## 4. Cost Safety & Teardown Rules

1. Never treat `$10/mo` `CloudDesk-ITSM-Budget` as a hard cap — check actual spend and remaining credits in **[AWS Settings](https://settings.aws.com/)** regularly.
2. When stopping EC2 temporarily (between demos), EBS storage (`$1.92/mo`) still accrues until terminated.
3. For full teardown after academic evaluation/testing: back up DB + S3 locally first, then run `terraform destroy` (note: S3 has `force_destroy = false`, so empty the bucket intentionally only after verifying your local backup).
4. **Never deploy** until you confirm whether Free Tier waivers/credits cover your selected option and explicitly approve `terraform apply`.
