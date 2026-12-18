output "neon_project_id" {
  description = "Neon project ID."
  value       = neon_project.main.id
}

output "neon_database_url_direct" {
  description = "Direct Neon PostgreSQL connection URI for schema/seed scripts."
  value       = neon_project.main.connection_uri
  sensitive   = true
}

output "neon_database_url_pooled" {
  description = "Pooled Neon PostgreSQL connection URI injected into Vercel runtime."
  value       = neon_project.main.connection_uri_pooler
  sensitive   = true
}

output "r2_bucket_name" {
  description = "Cloudflare R2 bucket name storing product media assets."
  value       = cloudflare_r2_bucket.media.name
}

output "r2_s3_endpoint" {
  description = "Cloudflare R2 S3-compatible endpoint for aws s3 sync."
  value       = "https://${var.cloudflare_account_id}.r2.cloudflarestorage.com"
}

output "r2_public_base_url" {
  description = "Public HTTPS base URL for product media assets (MEDIA_BASE_URL)."
  value       = local.r2_public_base_url
}

output "vercel_project_id" {
  description = "Vercel project ID."
  value       = vercel_project.web.id
}

output "vercel_project_name" {
  description = "Vercel project name."
  value       = vercel_project.web.name
}

output "app_base_url" {
  description = "Effective APP_BASE_URL configured on Vercel."
  value       = local.effective_app_url
}
