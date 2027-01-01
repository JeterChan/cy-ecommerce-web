locals {
  resource_prefix    = "${var.project_name}-${var.environment}"
  r2_public_base_url = "https://${cloudflare_r2_managed_domain.media_public.domain}"
  effective_app_url  = var.app_base_url != "" ? var.app_base_url : "https://${vercel_project.web.name}.vercel.app"
  vercel_env_targets = ["production", "preview"]

  plain_vercel_env_vars = {
    MEDIA_BASE_URL              = local.r2_public_base_url
    PG_POOL_MAX                 = "5"
    PG_POOL_IDLE_TIMEOUT_MS     = "10000"
    OWNER_NOTIFY_EMAIL          = var.owner_notify_email
    SMTP_HOST                   = var.smtp_host
    SMTP_PORT                   = var.smtp_port
    SMTP_SECURE                 = var.smtp_secure
    SMTP_USER                   = var.smtp_user
    SMTP_FROM                   = var.smtp_from
    NEXT_PUBLIC_LINE_OA_ID      = var.next_public_line_oa_id
    NEXT_PUBLIC_LINE_OA_URL     = var.next_public_line_oa_url
    OTEL_EXPORTER_OTLP_ENDPOINT = var.otel_exporter_otlp_endpoint
    OTEL_SERVICE_NAME           = var.otel_service_name
    LOG_LEVEL                   = "info"
  }
}

resource "random_id" "admin_session_secret" {
  byte_length = 32
}

# 1. Neon PostgreSQL 16 (Free tier: 0.5 GB storage, pg_trgm supported, auto-wake)
resource "neon_project" "main" {
  name                      = local.resource_prefix
  org_id                    = var.neon_org_id
  pg_version                = var.neon_pg_version
  region_id                 = var.neon_region_id
  history_retention_seconds = var.neon_history_retention_seconds
}

# 2. Cloudflare R2 bucket & public *.r2.dev domain (Free tier: 10 GB, 0 egress)
resource "cloudflare_r2_bucket" "media" {
  account_id = var.cloudflare_account_id
  name       = "${local.resource_prefix}-media"
  location   = var.r2_bucket_location

  lifecycle {
    ignore_changes = [location, jurisdiction]
  }
}

resource "cloudflare_r2_managed_domain" "media_public" {
  account_id  = var.cloudflare_account_id
  bucket_name = cloudflare_r2_bucket.media.name
  enabled     = true
}

# 3. Vercel Next.js project linked to GitHub
resource "vercel_project" "web" {
  name      = local.resource_prefix
  framework = "nextjs"

  git_repository = {
    type              = "github"
    repo              = var.github_repo
    production_branch = var.production_branch
  }
}

resource "vercel_project_environment_variable" "plain" {
  for_each = {
    for k, v in local.plain_vercel_env_vars : k => v
    if v != ""
  }

  project_id = vercel_project.web.id
  key        = each.key
  value      = each.value
  target     = local.vercel_env_targets
}

resource "vercel_project_environment_variable" "app_base_url" {
  count = local.effective_app_url != "" ? 1 : 0

  project_id = vercel_project.web.id
  key        = "APP_BASE_URL"
  value      = local.effective_app_url
  target     = ["production"]
}

resource "vercel_project_environment_variable" "robots_disallow_all_production" {
  project_id = vercel_project.web.id
  key        = "ROBOTS_DISALLOW_ALL"
  value      = tostring(var.robots_disallow_all)
  target     = var.robots_disallow_all ? ["production", "preview"] : ["production"]
}

resource "vercel_project_environment_variable" "robots_disallow_all_preview" {
  count = var.robots_disallow_all ? 0 : 1

  project_id = vercel_project.web.id
  key        = "ROBOTS_DISALLOW_ALL"
  value      = "true"
  target     = ["preview"]
}

resource "vercel_project_environment_variable" "database_url" {
  project_id = vercel_project.web.id
  key        = "DATABASE_URL"
  value      = neon_project.main.connection_uri_pooler
  sensitive  = true
  target     = local.vercel_env_targets
}

resource "vercel_project_environment_variable" "admin_session_secret" {
  project_id = vercel_project.web.id
  key        = "ADMIN_SESSION_SECRET"
  value      = random_id.admin_session_secret.hex
  sensitive  = true
  target     = local.vercel_env_targets
}

resource "vercel_project_environment_variable" "smtp_pass" {
  count = nonsensitive(var.smtp_pass != "") ? 1 : 0

  project_id = vercel_project.web.id
  key        = "SMTP_PASS"
  value      = var.smtp_pass
  sensitive  = true
  target     = local.vercel_env_targets
}

resource "vercel_project_environment_variable" "line_channel_access_token" {
  count = nonsensitive(var.line_channel_access_token != "") ? 1 : 0

  project_id = vercel_project.web.id
  key        = "LINE_CHANNEL_ACCESS_TOKEN"
  value      = var.line_channel_access_token
  sensitive  = true
  target     = local.vercel_env_targets
}

resource "vercel_project_environment_variable" "line_owner_user_id" {
  count = nonsensitive(var.line_owner_user_id != "") ? 1 : 0

  project_id = vercel_project.web.id
  key        = "LINE_OWNER_USER_ID"
  value      = var.line_owner_user_id
  sensitive  = true
  target     = local.vercel_env_targets
}

resource "vercel_project_environment_variable" "otel_exporter_otlp_headers" {
  count = nonsensitive(var.otel_exporter_otlp_headers != "") ? 1 : 0

  project_id = vercel_project.web.id
  key        = "OTEL_EXPORTER_OTLP_HEADERS"
  value      = var.otel_exporter_otlp_headers
  sensitive  = true
  target     = local.vercel_env_targets
}
