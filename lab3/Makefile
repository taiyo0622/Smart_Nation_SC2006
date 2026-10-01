.DEFAULT_GOAL := help

.PHONY: help install dev stop typecheck test test-db admin-bootstrap build check start start-local env-encrypt env-decrypt env-keys prisma-format prisma-validate db-pull db-migrate db-status db-deploy clean

help: ## Show the available commands
	@awk 'BEGIN {FS = ":.*## "; printf "TuitionFinder SG commands:\n\n"} /^[a-zA-Z0-9_-]+:.*## / {printf "  %-14s %s\n", $$1, $$2}' $(MAKEFILE_LIST)

install: ## Install dependencies and register the Git pre-commit hook
	npm install

dev: ## Run the development server with automatic reload
	npm run dev

stop: ## Stop this project's server and dev watcher (default: development env)
	npm run stop -- -f $(or $(ENV_FILE),.env)

typecheck: ## Check TypeScript without generating JavaScript
	npm run typecheck

test: ## Run the automated tests
	npm test

test-db: ## Run database acceptance tests; all synthetic fixtures are rolled back
	npm run test:db

admin-bootstrap: ## Provision the first admin using BOOTSTRAP_ADMIN_TOKEN (verified provider token)
	npm run admin:bootstrap

build: ## Compile TypeScript into the production dist directory
	npm run build

check: ## Type-check, test, and build the application
	npm run check

start: build ## Build and run with the production environment
	npm run start

start-local: build ## Build and run with the development environment
	npm run start:local

env-encrypt: ## Encrypt the development and production environment files
	npm run env:encrypt

env-decrypt: ## Decrypt both env files locally; re-encrypt before committing
	npm run env:decrypt

env-keys: ## Display dotenvx key pairs; treat the output as secret
	npm run env:keys

prisma-format: ## Format the Prisma schema
	npm run prisma:format

prisma-validate: ## Validate the Prisma schema and configuration
	npm run prisma:validate

db-pull: ## Introspect the database and replace the local Prisma schema
	npm run prisma:pull

db-migrate: ## Create and apply a development migration: make db-migrate name=change_name
	@test -n "$(name)" || (echo "Usage: make db-migrate name=change_name" && exit 2)
	npm run prisma:migrate -- --name "$(name)"

db-status: ## Show the migration status of the development database
	npm run prisma:migrate:status

db-deploy: ## Apply committed migrations using the production environment
	npm run prisma:migrate:deploy

clean: ## Remove generated production output and test coverage
	rm -rf dist coverage
