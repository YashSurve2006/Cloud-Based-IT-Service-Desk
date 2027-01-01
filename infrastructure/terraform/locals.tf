data "aws_caller_identity" "current" {}

data "aws_availability_zones" "available" {
  state = "available"
}

locals {
  name_prefix = "${var.project_name}-${var.environment}"
  is_arm      = startswith(var.ec2_instance_type, "t4g.")
  ec2_arch    = local.is_arm ? "arm64" : "x86_64"

  app_log_group_name         = "/${local.name_prefix}/app"
  nginx_error_log_group_name = "/${local.name_prefix}/nginx-error"
  log_group_arn_prefix       = "arn:aws:logs:${var.aws_region}:${data.aws_caller_identity.current.account_id}:log-group:/${local.name_prefix}/*"

  common_tags = {
    Project     = "CloudDesk-ITSM"
    Environment = var.environment
    ManagedBy   = "Terraform"
    Owner       = var.owner
    CostCenter  = "FreePlan-Protected"
    Region      = var.aws_region
  }
}
