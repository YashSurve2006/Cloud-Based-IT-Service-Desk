variable "name_prefix" { type = string }
variable "s3_bucket_arn" {
  type    = string
  default = null
}
variable "sns_topic_arns" {
  type    = list(string)
  default = []
}
variable "log_group_prefix" { type = string }

data "aws_iam_policy_document" "ec2_assume" {
  statement {
    actions = ["sts:AssumeRole"]
    principals {
      type        = "Service"
      identifiers = ["ec2.amazonaws.com"]
    }
  }
}

resource "aws_iam_role" "ec2" {
  name               = "${var.name_prefix}-ec2-role"
  assume_role_policy = data.aws_iam_policy_document.ec2_assume.json
}

# Enables browser/CLI Session Manager access without opening SSH port 22
resource "aws_iam_role_policy_attachment" "ssm_core" {
  role       = aws_iam_role.ec2.name
  policy_arn = "arn:aws:iam::aws:policy/AmazonSSMManagedInstanceCore"
}

data "aws_iam_policy_document" "app_least_privilege" {
  statement {
    sid    = "CloudWatchLogsScoped"
    effect = "Allow"
    actions = [
      "logs:CreateLogStream",
      "logs:PutLogEvents",
      "logs:DescribeLogStreams",
    ]
    resources = [var.log_group_prefix]
  }

  dynamic "statement" {
    for_each = var.s3_bucket_arn != null ? [1] : []
    content {
      sid    = "S3AttachmentsAndBackupsScoped"
      effect = "Allow"
      actions = [
        "s3:PutObject",
        "s3:GetObject",
        "s3:DeleteObject",
      ]
      resources = [
        "${var.s3_bucket_arn}/tickets/*",
        "${var.s3_bucket_arn}/backups/mysql/*",
      ]
    }
  }

  dynamic "statement" {
    for_each = var.s3_bucket_arn != null ? [1] : []
    content {
      sid       = "S3ReleasePullReadOnly"
      effect    = "Allow"
      actions   = ["s3:GetObject"]
      resources = ["${var.s3_bucket_arn}/releases/*"]
    }
  }

  dynamic "statement" {
    for_each = length(var.sns_topic_arns) > 0 ? [1] : []
    content {
      sid       = "SNSPublishScoped"
      effect    = "Allow"
      actions   = ["sns:Publish"]
      resources = var.sns_topic_arns
    }
  }
}

resource "aws_iam_role_policy" "app" {
  name   = "${var.name_prefix}-app-least-privilege"
  role   = aws_iam_role.ec2.id
  policy = data.aws_iam_policy_document.app_least_privilege.json
}

resource "aws_iam_instance_profile" "ec2" {
  name = "${var.name_prefix}-ec2-profile"
  role = aws_iam_role.ec2.name
}

output "role_name" { value = aws_iam_role.ec2.name }
output "instance_profile_name" { value = aws_iam_instance_profile.ec2.name }
