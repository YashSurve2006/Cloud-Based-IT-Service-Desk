variable "aws_region" {
  description = "Assigned single AWS Region for the project (new AWS experience prohibits multi-Region resources)."
  type        = string
  default     = "ap-southeast-2"

  validation {
    condition     = var.aws_region == "ap-southeast-2"
    error_message = "This project is pinned to ap-southeast-2 (Sydney). Do not target other Regions."
  }
}

variable "aws_profile" {
  description = "Named AWS CLI profile using temporary browser-based credentials (aws login)."
  type        = string
  default     = "clouddesk-itsm"
}

variable "project_name" {
  description = "Short slug used for resource naming and tagging."
  type        = string
  default     = "clouddesk-itsm"

  validation {
    condition     = can(regex("^[a-z0-9-]+$", var.project_name))
    error_message = "project_name must contain only lowercase letters, digits, and hyphens."
  }
}

variable "environment" {
  description = "Deployment environment label."
  type        = string
  default     = "prod"

  validation {
    condition     = contains(["dev", "staging", "prod"], var.environment)
    error_message = "environment must be one of dev, staging, or prod."
  }
}

variable "owner" {
  description = "Owner tag for cost accountability."
  type        = string
  default     = "clouddesk-itsm-team"
}

# --- Architecture Selection (Cost & Free-Plan Controls) ---
variable "enable_rds" {
  description = "Option A (true): provision private RDS MySQL 8.0 (~$21+/mo base + storage). Option B (false, recommended default): run MySQL 8.0 locally on EC2 with S3 backups."
  type        = bool
  default     = false
}

variable "enable_s3" {
  description = "Create a private encrypted S3 bucket for ticket attachments and optional DB backups."
  type        = bool
  default     = true
}

variable "enable_sns" {
  description = "Create SNS topics for ticket notifications and critical alerts (requires manual email confirmation)."
  type        = bool
  default     = false
}

variable "enable_cloudfront" {
  description = "Provision CloudFront HTTPS front door (*.cloudfront.net) so COOKIE_SECURE=true works without buying a domain."
  type        = bool
  default     = true
}

variable "enable_cloudwatch_alarms" {
  description = "Create basic CloudWatch metric alarms (stays within Always Free 10-alarm allowance)."
  type        = bool
  default     = true
}

# --- Networking ---
variable "vpc_cidr" {
  description = "CIDR block for the dedicated VPC (no NAT Gateway is provisioned)."
  type        = string
  default     = "10.0.0.0/16"
}

variable "public_subnet_cidr" {
  description = "CIDR block for the public subnet hosting the EC2 application instance."
  type        = string
  default     = "10.0.1.0/24"
}

variable "private_db_subnet_cidrs" {
  description = "Two private subnet CIDRs across two AZs (created only when enable_rds = true)."
  type        = list(string)
  default     = ["10.0.10.0/24", "10.0.20.0/24"]

  validation {
    condition     = length(var.private_db_subnet_cidrs) == 2
    error_message = "Exactly two private DB subnet CIDRs are required for an RDS subnet group."
  }
}

variable "admin_ssh_cidr" {
  description = "Optional /32 CIDR for emergency SSH. Leave empty (recommended) to use AWS SSM Session Manager with port 22 closed."
  type        = string
  default     = ""

  validation {
    condition     = var.admin_ssh_cidr == "" || (var.admin_ssh_cidr != "0.0.0.0/0" && can(cidrhost(var.admin_ssh_cidr, 0)))
    error_message = "admin_ssh_cidr must be empty or a valid restricted CIDR (never 0.0.0.0/0)."
  }
}

# --- Compute (EC2) ---
variable "ec2_instance_type" {
  description = "EC2 instance type. t4g.micro (ARM64) is the lowest-cost option in ap-southeast-2 ($7.74/mo On-Demand)."
  type        = string
  default     = "t4g.micro"

  validation {
    condition     = contains(["t4g.micro", "t4g.small", "t3.micro", "t3.small", "t2.micro"], var.ec2_instance_type)
    error_message = "Restricted to cost-safe burstable micro/small instances."
  }
}

variable "ec2_root_volume_gb" {
  description = "Encrypted gp3 EBS root volume size in GiB ($0.096/GB-mo in ap-southeast-2)."
  type        = number
  default     = 20

  validation {
    condition     = var.ec2_root_volume_gb >= 16 && var.ec2_root_volume_gb <= 40
    error_message = "Keep EBS root volume between 16 GB and 40 GB to protect credits."
  }
}

# --- Optional RDS MySQL (Option A only) ---
variable "rds_instance_class" {
  description = "RDS instance class when enable_rds = true."
  type        = string
  default     = "db.t4g.micro"

  validation {
    condition     = contains(["db.t4g.micro", "db.t3.micro"], var.rds_instance_class)
    error_message = "Restricted to Free-Tier-class micro RDS instances."
  }
}

variable "rds_allocated_storage_gb" {
  description = "RDS gp3 storage in GiB ($0.138/GB-mo in ap-southeast-2)."
  type        = number
  default     = 20
}

variable "rds_engine_version" {
  description = "MySQL 8.0 minor version (verify orderability in ap-southeast-2 after activation)."
  type        = string
  default     = "8.0"
}

variable "db_name" {
  description = "MySQL database name."
  type        = string
  default     = "it_service_desk"
}

variable "db_master_username" {
  description = "RDS master username (used only when enable_rds = true; never use root)."
  type        = string
  default     = "clouddesk_admin"
}

variable "db_master_password" {
  description = "RDS master password (supply via TF_VAR_db_master_password; never commit)."
  type        = string
  default     = null
  sensitive   = true
}

variable "rds_deletion_protection" {
  description = "Set true once production data is live; keep false during initial teardown testing."
  type        = bool
  default     = false
}

# --- Notifications & Logging ---
variable "alert_email" {
  description = "Optional email subscribed to the critical-alerts SNS topic (requires clicking AWS email confirmation)."
  type        = string
  default     = ""
}

variable "log_retention_days" {
  description = "CloudWatch Logs retention in days (short retention protects Free Tier limits)."
  type        = number
  default     = 14
}

variable "cloudfront_price_class" {
  description = "CloudFront edge distribution price class."
  type        = string
  default     = "PriceClass_200"
}
