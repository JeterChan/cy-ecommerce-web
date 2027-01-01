variable "environment" {
  description = "Deployment environment name (e.g. staging or production)."
  type        = string
  default     = "staging"

  validation {
    condition     = contains(["staging", "production"], var.environment)
    error_message = "environment must be either 'staging' or 'production'."
  }
}

variable "project_name" {
  description = "Base name prefix for Neon, R2, and Vercel resources."
  type        = string
  default     = "cy-ecommerce-web"
}

variable "neon_region_id" {
  description = "Neon region ID close to Taiwan (e.g. aws-ap-southeast-1)."
  type        = string
  default     = "aws-ap-southeast-1"
}

variable "neon_org_id" {
  description = "Optional Neon Organization ID (starts with org-). Required by Neon when using a personal API key in an organization."
  type        = string
  default     = null
}

variable "neon_pg_version" {
  description = "PostgreSQL major version on Neon."
  type        = number
  default     = 16
}

variable "neon_history_retention_seconds" {
  description = "Point-in-time recovery history retention window on Neon in seconds (Free tier max: 21600 = 6h)."
  type        = number
  default     = 21600
}

variable "cloudflare_account_id" {
  description = "Cloudflare Account ID where the R2 bucket is created."
  type        = string
}

variable "r2_bucket_location" {
  description = "Cloudflare R2 location hint (apac recommended for Taiwan)."
  type        = string
  default     = "apac"
}

variable "vercel_team_id" {
  description = "Optional Vercel Team ID. Leave null for personal Hobby accounts."
  type        = string
  default     = null
}

variable "github_repo" {
  description = "GitHub repository slug in owner/name format."
  type        = string
  default     = "JeterChan/cy-ecommerce-web"
}

variable "production_branch" {
  description = "Git branch deployed to Vercel production target."
  type        = string
  default     = "main"
}

variable "app_base_url" {
  description = "Public HTTPS base URL without trailing slash. Defaults to https://<vercel-project-name>.vercel.app when empty."
  type        = string
  default     = ""
}

variable "robots_disallow_all" {
  description = "When true, serves Disallow: / and noindex/nofollow (recommended for staging)."
  type        = bool
  default     = true
}

variable "owner_notify_email" {
  description = "Owner email address that receives new quote and confirmation alerts."
  type        = string
  default     = ""
}

variable "smtp_host" {
  description = "SMTP server hostname (e.g. smtp.gmail.com). Leave empty to log emails only."
  type        = string
  default     = ""
}

variable "smtp_port" {
  description = "SMTP server port."
  type        = string
  default     = "587"
}

variable "smtp_secure" {
  description = "Use implicit TLS (true for port 465, false for port 587 STARTTLS)."
  type        = string
  default     = "false"
}

variable "smtp_user" {
  description = "SMTP login username."
  type        = string
  default     = ""
}

variable "smtp_pass" {
  description = "SMTP password or Gmail 16-char App Password."
  type        = string
  sensitive   = true
  default     = ""
}

variable "smtp_from" {
  description = "Sender display name and address for outgoing emails."
  type        = string
  default     = "駿英企業社 <noreply@junying.tw>"
}

variable "next_public_line_oa_id" {
  description = "LINE Official Account ID displayed in storefront and quotes."
  type        = string
  default     = "@066bmnnh"
}

variable "next_public_line_oa_url" {
  description = "LINE Official Account add-friend URL used for buttons and QR codes."
  type        = string
  default     = "https://line.me/R/ti/p/%40066bmnnh"
}

variable "line_channel_access_token" {
  description = "LINE Messaging API long-lived Channel Access Token (optional)."
  type        = string
  sensitive   = true
  default     = ""
}

variable "line_owner_user_id" {
  description = "Owner LINE userId (starts with U, 33 chars) for push alerts (optional)."
  type        = string
  sensitive   = true
  default     = ""
}

variable "otel_exporter_otlp_endpoint" {
  description = "Optional OpenTelemetry OTLP HTTP endpoint base URL (e.g. Grafana Cloud OTLP endpoint)."
  type        = string
  default     = ""
}

variable "otel_service_name" {
  description = "Optional OpenTelemetry service name override (defaults to cy-ecommerce-web in app)."
  type        = string
  default     = ""
}

variable "otel_exporter_otlp_headers" {
  description = "Optional comma-separated OTLP headers in standard key=value format (e.g. Authorization=Basic%20<base64>)."
  type        = string
  sensitive   = true
  default     = ""
}
