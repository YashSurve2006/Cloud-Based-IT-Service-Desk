variable "name_prefix" { type = string }
variable "subnet_id" { type = string }
variable "security_group_id" { type = string }
variable "instance_profile_name" { type = string }
variable "instance_type" { type = string }
variable "ami_architecture" { type = string }
variable "root_volume_gb" { type = number }
variable "install_local_mysql" { type = bool }
variable "aws_region" { type = string }
variable "app_log_group_name" { type = string }
variable "nginx_error_log_group" { type = string }
variable "origin_verify_header" {
  type      = string
  sensitive = true
}
variable "enforce_origin_verify" { type = bool }

# Official Canonical Ubuntu 24.04 LTS AMI (free public OS image, NOT Marketplace)
data "aws_ami" "ubuntu_2404" {
  most_recent = true
  owners      = ["099720109477"]

  filter {
    name   = "name"
    values = ["ubuntu/images/hvm-ssd-gp3/ubuntu-noble-24.04-${var.ami_architecture == "arm64" ? "arm64" : "amd64"}-server-*"]
  }

  filter {
    name   = "virtualization-type"
    values = ["hvm"]
  }
}

resource "aws_instance" "app" {
  ami                         = data.aws_ami.ubuntu_2404.id
  instance_type               = var.instance_type
  subnet_id                   = var.subnet_id
  vpc_security_group_ids      = [var.security_group_id]
  iam_instance_profile        = var.instance_profile_name
  associate_public_ip_address = true
  monitoring                  = false # Basic 5-min monitoring is free; avoid paid detailed monitoring

  metadata_options {
    http_endpoint               = "enabled"
    http_tokens                 = "required" # Enforce IMDSv2
    http_put_response_hop_limit = 1
  }

  root_block_device {
    volume_type           = "gp3"
    volume_size           = var.root_volume_gb
    encrypted             = true
    delete_on_termination = true
  }

  user_data = templatefile("${path.module}/user_data.sh.tftpl", {
    install_local_mysql   = var.install_local_mysql
    aws_region            = var.aws_region
    app_log_group_name    = var.app_log_group_name
    nginx_error_log_group = var.nginx_error_log_group
    origin_verify_header  = var.origin_verify_header
    enforce_origin_verify = var.enforce_origin_verify
  })

  user_data_replace_on_change = false

  tags = {
    Name = "${var.name_prefix}-app"
  }
}

output "instance_id" { value = aws_instance.app.id }
output "public_ip" { value = aws_instance.app.public_ip }
output "public_dns" { value = aws_instance.app.public_dns }
