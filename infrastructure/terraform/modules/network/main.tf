variable "name_prefix" { type = string }
variable "vpc_cidr" { type = string }
variable "public_subnet_cidr" { type = string }
variable "private_db_subnet_cidrs" { type = list(string) }
variable "availability_zones" { type = list(string) }
variable "enable_rds" { type = bool }
variable "enable_cloudfront" { type = bool }
variable "admin_ssh_cidr" { type = string }

resource "aws_vpc" "this" {
  cidr_block           = var.vpc_cidr
  enable_dns_hostnames = true
  enable_dns_support   = true

  tags = {
    Name = "${var.name_prefix}-vpc"
  }
}

resource "aws_internet_gateway" "this" {
  vpc_id = aws_vpc.this.id

  tags = {
    Name = "${var.name_prefix}-igw"
  }
}

# Public subnet for EC2 (NO NAT Gateway provisioned to prevent ~$32+/mo idle spend)
resource "aws_subnet" "public" {
  vpc_id                  = aws_vpc.this.id
  cidr_block              = var.public_subnet_cidr
  availability_zone       = var.availability_zones[0]
  map_public_ip_on_launch = true

  tags = {
    Name = "${var.name_prefix}-public-a"
    Tier = "public"
  }
}

resource "aws_route_table" "public" {
  vpc_id = aws_vpc.this.id

  route {
    cidr_block = "0.0.0.0/0"
    gateway_id = aws_internet_gateway.this.id
  }

  tags = {
    Name = "${var.name_prefix}-public-rt"
  }
}

resource "aws_route_table_association" "public" {
  subnet_id      = aws_subnet.public.id
  route_table_id = aws_route_table.public.id
}

# Optional private DB subnets across 2 AZs (created only for Option A: enable_rds = true)
resource "aws_subnet" "private_db" {
  count                   = var.enable_rds ? 2 : 0
  vpc_id                  = aws_vpc.this.id
  cidr_block              = var.private_db_subnet_cidrs[count.index]
  availability_zone       = var.availability_zones[count.index]
  map_public_ip_on_launch = false

  tags = {
    Name = "${var.name_prefix}-private-db-${count.index == 0 ? "a" : "b"}"
    Tier = "private-db"
  }
}

resource "aws_route_table" "private_db" {
  count  = var.enable_rds ? 1 : 0
  vpc_id = aws_vpc.this.id

  tags = {
    Name = "${var.name_prefix}-private-db-rt"
  }
}

resource "aws_route_table_association" "private_db" {
  count          = var.enable_rds ? 2 : 0
  subnet_id      = aws_subnet.private_db[count.index].id
  route_table_id = aws_route_table.private_db[0].id
}

resource "aws_db_subnet_group" "this" {
  count      = var.enable_rds ? 1 : 0
  name       = "${var.name_prefix}-db-subnets"
  subnet_ids = aws_subnet.private_db[*].id

  tags = {
    Name = "${var.name_prefix}-db-subnet-group"
  }
}

data "aws_ec2_managed_prefix_list" "cloudfront" {
  count = var.enable_cloudfront ? 1 : 0
  name  = "com.amazonaws.global.cloudfront.origin-facing"
}

resource "aws_security_group" "app" {
  name        = "${var.name_prefix}-sg-app"
  description = "Least-privilege SG for CloudDesk ITSM EC2 host"
  vpc_id      = aws_vpc.this.id

  dynamic "ingress" {
    for_each = var.enable_cloudfront ? [1] : []
    content {
      description     = "HTTP origin traffic from CloudFront only"
      from_port       = 80
      to_port         = 80
      protocol        = "tcp"
      prefix_list_ids = [data.aws_ec2_managed_prefix_list.cloudfront[0].id]
    }
  }

  dynamic "ingress" {
    for_each = var.enable_cloudfront ? [] : [1]
    content {
      description = "HTTPS direct traffic (when using custom domain + Certbot)"
      from_port   = 443
      to_port     = 443
      protocol    = "tcp"
      cidr_blocks = ["0.0.0.0/0"]
    }
  }

  dynamic "ingress" {
    for_each = var.enable_cloudfront ? [] : [1]
    content {
      description = "HTTP redirect / ACME challenge (when not using CloudFront)"
      from_port   = 80
      to_port     = 80
      protocol    = "tcp"
      cidr_blocks = ["0.0.0.0/0"]
    }
  }

  dynamic "ingress" {
    for_each = var.admin_ssh_cidr != "" ? [1] : []
    content {
      description = "Emergency SSH from restricted admin CIDR only"
      from_port   = 22
      to_port     = 22
      protocol    = "tcp"
      cidr_blocks = [var.admin_ssh_cidr]
    }
  }

  egress {
    description = "Allow outbound HTTPS for AWS APIs, OS security patches, and npm"
    from_port   = 443
    to_port     = 443
    protocol    = "tcp"
    cidr_blocks = ["0.0.0.0/0"]
  }

  egress {
    description = "Allow outbound HTTP for OS apt mirrors"
    from_port   = 80
    to_port     = 80
    protocol    = "tcp"
    cidr_blocks = ["0.0.0.0/0"]
  }

  dynamic "egress" {
    for_each = var.enable_rds ? [1] : []
    content {
      description = "Allow outbound MySQL only within the VPC (Option A RDS only)"
      from_port   = 3306
      to_port     = 3306
      protocol    = "tcp"
      cidr_blocks = [var.vpc_cidr]
    }
  }

  tags = {
    Name = "${var.name_prefix}-sg-app"
  }
}

resource "aws_security_group" "rds" {
  count       = var.enable_rds ? 1 : 0
  name        = "${var.name_prefix}-sg-rds"
  description = "Allow MySQL TCP 3306 strictly from sg-app"
  vpc_id      = aws_vpc.this.id

  ingress {
    description     = "MySQL from EC2 application SG only"
    from_port       = 3306
    to_port         = 3306
    protocol        = "tcp"
    security_groups = [aws_security_group.app.id]
  }

  tags = {
    Name = "${var.name_prefix}-sg-rds"
  }
}

output "vpc_id" { value = aws_vpc.this.id }
output "public_subnet_id" { value = aws_subnet.public.id }
output "app_security_group_id" { value = aws_security_group.app.id }
output "rds_security_group_id" { value = var.enable_rds ? aws_security_group.rds[0].id : null }
output "db_subnet_group_name" { value = var.enable_rds ? aws_db_subnet_group.this[0].name : null }
