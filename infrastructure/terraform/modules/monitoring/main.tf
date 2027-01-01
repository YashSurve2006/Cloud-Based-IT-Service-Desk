variable "name_prefix" { type = string }
variable "app_log_group_name" { type = string }
variable "nginx_error_log_group_name" { type = string }
variable "log_retention_days" { type = number }
variable "enable_cloudwatch_alarms" { type = bool }
variable "ec2_instance_id" { type = string }
variable "rds_instance_id" {
  type    = string
  default = null
}
variable "alarm_sns_topic_arn" {
  type    = string
  default = null
}

resource "aws_cloudwatch_log_group" "app" {
  name              = var.app_log_group_name
  retention_in_days = var.log_retention_days
}

resource "aws_cloudwatch_log_group" "nginx_error" {
  name              = var.nginx_error_log_group_name
  retention_in_days = var.log_retention_days
}

locals {
  alarm_actions = var.alarm_sns_topic_arn != null ? [var.alarm_sns_topic_arn] : []
}

# Stays strictly inside CloudWatch Always Free allowance (max 10 alarms total)
resource "aws_cloudwatch_metric_alarm" "ec2_high_cpu" {
  count               = var.enable_cloudwatch_alarms ? 1 : 0
  alarm_name          = "${var.name_prefix}-ec2-high-cpu"
  comparison_operator = "GreaterThanThreshold"
  evaluation_periods  = 2
  metric_name         = "CPUUtilization"
  namespace           = "AWS/EC2"
  period              = 300
  statistic           = "Average"
  threshold           = 80
  alarm_description   = "EC2 CPU utilization exceeded 80% for 10 minutes."
  alarm_actions       = local.alarm_actions

  dimensions = {
    InstanceId = var.ec2_instance_id
  }
}

resource "aws_cloudwatch_metric_alarm" "ec2_status_check" {
  count               = var.enable_cloudwatch_alarms ? 1 : 0
  alarm_name          = "${var.name_prefix}-ec2-status-check"
  comparison_operator = "GreaterThanThreshold"
  evaluation_periods  = 2
  metric_name         = "StatusCheckFailed"
  namespace           = "AWS/EC2"
  period              = 60
  statistic           = "Maximum"
  threshold           = 0
  alarm_description   = "EC2 system or instance status check failed."
  alarm_actions       = local.alarm_actions

  dimensions = {
    InstanceId = var.ec2_instance_id
  }
}

resource "aws_cloudwatch_metric_alarm" "rds_low_storage" {
  count               = var.enable_cloudwatch_alarms && var.rds_instance_id != null ? 1 : 0
  alarm_name          = "${var.name_prefix}-rds-low-storage"
  comparison_operator = "LessThanThreshold"
  evaluation_periods  = 1
  metric_name         = "FreeStorageSpace"
  namespace           = "AWS/RDS"
  period              = 300
  statistic           = "Average"
  threshold           = 2147483648 # 2 GiB
  alarm_description   = "RDS free storage fell below 2 GiB."
  alarm_actions       = local.alarm_actions

  dimensions = {
    DBInstanceIdentifier = var.rds_instance_id
  }
}

output "app_log_group_name" { value = aws_cloudwatch_log_group.app.name }
output "nginx_error_log_group_name" { value = aws_cloudwatch_log_group.nginx_error.name }
