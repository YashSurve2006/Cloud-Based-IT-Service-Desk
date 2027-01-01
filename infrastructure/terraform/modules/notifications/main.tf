variable "name_prefix" { type = string }
variable "alert_email" {
  type    = string
  default = ""
}

resource "aws_sns_topic" "tickets" {
  name = "${var.name_prefix}-ticket-notifications"
}

resource "aws_sns_topic" "critical" {
  name = "${var.name_prefix}-infra-critical-alerts"
}

# Note: Recipients must manually click the AWS confirmation email link.
resource "aws_sns_topic_subscription" "critical_email" {
  count     = var.alert_email != "" ? 1 : 0
  topic_arn = aws_sns_topic.critical.arn
  protocol  = "email"
  endpoint  = var.alert_email
}

output "ticket_topic_arn" { value = aws_sns_topic.tickets.arn }
output "critical_topic_arn" { value = aws_sns_topic.critical.arn }
