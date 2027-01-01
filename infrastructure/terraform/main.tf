resource "random_password" "origin_verify" {
  length  = 32
  special = false
}

module "network" {
  source = "./modules/network"

  name_prefix             = local.name_prefix
  vpc_cidr                = var.vpc_cidr
  public_subnet_cidr      = var.public_subnet_cidr
  private_db_subnet_cidrs = var.private_db_subnet_cidrs
  availability_zones      = slice(data.aws_availability_zones.available.names, 0, 2)
  enable_rds              = var.enable_rds
  enable_cloudfront       = var.enable_cloudfront
  admin_ssh_cidr          = var.admin_ssh_cidr
}

module "storage" {
  count  = var.enable_s3 ? 1 : 0
  source = "./modules/storage"

  name_prefix = local.name_prefix
  account_id  = data.aws_caller_identity.current.account_id
}

module "notifications" {
  count  = var.enable_sns ? 1 : 0
  source = "./modules/notifications"

  name_prefix = local.name_prefix
  alert_email = var.alert_email
}

module "monitoring" {
  source = "./modules/monitoring"

  name_prefix                = local.name_prefix
  app_log_group_name         = local.app_log_group_name
  nginx_error_log_group_name = local.nginx_error_log_group_name
  log_retention_days         = var.log_retention_days
  enable_cloudwatch_alarms   = var.enable_cloudwatch_alarms
  ec2_instance_id            = module.compute.instance_id
  rds_instance_id            = var.enable_rds ? module.database[0].db_instance_id : null
  alarm_sns_topic_arn        = var.enable_sns ? module.notifications[0].critical_topic_arn : null
}

module "iam" {
  source = "./modules/iam"

  name_prefix      = local.name_prefix
  s3_bucket_arn    = var.enable_s3 ? module.storage[0].bucket_arn : null
  sns_topic_arns   = var.enable_sns ? [module.notifications[0].ticket_topic_arn, module.notifications[0].critical_topic_arn] : []
  log_group_prefix = local.log_group_arn_prefix
}

module "database" {
  count  = var.enable_rds ? 1 : 0
  source = "./modules/database"

  name_prefix          = local.name_prefix
  db_subnet_group_name = module.network.db_subnet_group_name
  security_group_id    = module.network.rds_security_group_id
  instance_class       = var.rds_instance_class
  allocated_storage_gb = var.rds_allocated_storage_gb
  engine_version       = var.rds_engine_version
  db_name              = var.db_name
  master_username      = var.db_master_username
  master_password      = var.db_master_password
  deletion_protection  = var.rds_deletion_protection
}

module "compute" {
  source = "./modules/compute"

  name_prefix           = local.name_prefix
  subnet_id             = module.network.public_subnet_id
  security_group_id     = module.network.app_security_group_id
  instance_profile_name = module.iam.instance_profile_name
  instance_type         = var.ec2_instance_type
  ami_architecture      = local.ec2_arch
  root_volume_gb        = var.ec2_root_volume_gb
  install_local_mysql   = !var.enable_rds
  aws_region            = var.aws_region
  app_log_group_name    = local.app_log_group_name
  nginx_error_log_group = local.nginx_error_log_group_name
  origin_verify_header  = random_password.origin_verify.result
  enforce_origin_verify = var.enable_cloudfront
}

module "cdn_tls" {
  count  = var.enable_cloudfront ? 1 : 0
  source = "./modules/cdn_tls"

  name_prefix          = local.name_prefix
  origin_domain_name   = module.compute.public_dns
  origin_verify_header = random_password.origin_verify.result
  price_class          = var.cloudfront_price_class
}
