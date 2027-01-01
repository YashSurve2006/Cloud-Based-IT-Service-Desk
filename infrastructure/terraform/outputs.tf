output "aws_region" {
  description = "Target AWS Region."
  value       = var.aws_region
}

output "architecture_mode" {
  description = "Selected database architecture mode."
  value       = var.enable_rds ? "OPTION_A_EC2_PLUS_RDS" : "OPTION_B_SINGLE_EC2_LOCAL_MYSQL"
}

output "ec2_instance_id" {
  description = "EC2 instance ID (use with AWS SSM Session Manager)."
  value       = module.compute.instance_id
}

output "ec2_public_ip" {
  description = "Public IPv4 assigned to EC2 (note: direct HTTP blocked when enable_cloudfront = true)."
  value       = module.compute.public_ip
}

output "public_https_url" {
  description = "Public HTTPS base URL for CloudDesk ITSM (when CloudFront is enabled)."
  value       = var.enable_cloudfront ? "https://${module.cdn_tls[0].domain_name}" : null
}

output "rds_endpoint" {
  description = "Private RDS MySQL endpoint (only when enable_rds = true)."
  value       = var.enable_rds ? module.database[0].endpoint : null
}

output "s3_bucket_name" {
  description = "Private S3 bucket name for ticket attachments and optional DB backups."
  value       = var.enable_s3 ? module.storage[0].bucket_name : null
}

output "sns_ticket_topic_arn" {
  description = "SNS ticket notifications topic ARN (only when enable_sns = true)."
  value       = var.enable_sns ? module.notifications[0].ticket_topic_arn : null
}

output "sns_critical_topic_arn" {
  description = "SNS critical alerts topic ARN (only when enable_sns = true)."
  value       = var.enable_sns ? module.notifications[0].critical_topic_arn : null
}

output "cloudwatch_log_groups" {
  description = "CloudWatch Log Groups configured with short retention."
  value = {
    app         = module.monitoring.app_log_group_name
    nginx_error = module.monitoring.nginx_error_log_group_name
  }
}

output "ssm_connect_command" {
  description = "Command to open a secure shell without SSH port 22."
  value       = "aws ssm start-session --target ${module.compute.instance_id} --region ${var.aws_region} --profile ${var.aws_profile}"
}
