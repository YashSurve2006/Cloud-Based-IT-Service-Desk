variable "name_prefix" { type = string }
variable "db_subnet_group_name" { type = string }
variable "security_group_id" { type = string }
variable "instance_class" { type = string }
variable "allocated_storage_gb" { type = number }
variable "engine_version" { type = string }
variable "db_name" { type = string }
variable "master_username" { type = string }
variable "master_password" {
  type      = string
  sensitive = true
}
variable "deletion_protection" { type = bool }

resource "aws_db_instance" "mysql" {
  identifier                 = "${var.name_prefix}-mysql"
  engine                     = "mysql"
  engine_version             = var.engine_version
  instance_class             = var.instance_class
  allocated_storage          = var.allocated_storage_gb
  max_allocated_storage      = var.allocated_storage_gb # Disable autoscaling to prevent runaway spend
  storage_type               = "gp3"
  storage_encrypted          = true
  db_name                    = var.db_name
  username                   = var.master_username
  password                   = var.master_password
  db_subnet_group_name       = var.db_subnet_group_name
  vpc_security_group_ids     = [var.security_group_id]
  publicly_accessible        = false
  multi_az                   = false
  backup_retention_period    = 7
  auto_minor_version_upgrade = true
  deletion_protection        = var.deletion_protection
  skip_final_snapshot        = !var.deletion_protection
  final_snapshot_identifier  = var.deletion_protection ? "${var.name_prefix}-final-snapshot" : null

  lifecycle {
    precondition {
      condition     = var.master_password != null && length(var.master_password) >= 16
      error_message = "Set TF_VAR_db_master_password (at least 16 characters) when enable_rds = true."
    }
  }
}

output "db_instance_id" { value = aws_db_instance.mysql.identifier }
output "endpoint" { value = aws_db_instance.mysql.address }
