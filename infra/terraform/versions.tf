terraform {
  required_version = ">= 1.6.0"

  required_providers {
    neon = {
      source  = "kislerdm/neon"
      version = "~> 0.6"
    }
    cloudflare = {
      source  = "cloudflare/cloudflare"
      version = "~> 5.0"
    }
    vercel = {
      source  = "vercel/vercel"
      version = "~> 2.0"
    }
    random = {
      source  = "hashicorp/random"
      version = "~> 3.6"
    }
  }
}

# Authentication is read from standard provider environment variables:
# - NEON_API_KEY
# - CLOUDFLARE_API_TOKEN
# - VERCEL_API_TOKEN
provider "neon" {}

provider "cloudflare" {}

provider "vercel" {
  team = var.vercel_team_id
}
