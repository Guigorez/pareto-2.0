# `backend/` — FROZEN (BACKUP / ROLLBACK ONLY)

> [!WARNING]
> **This Python/FastAPI backend is frozen for backup and emergency rollback only.**
> Do **not** add new features, endpoints, or business logic here.
> All new backend development **MUST** be implemented in [`backend-rust/`](../backend-rust/).

## Emergency Rollback Instructions

### Option 1: Azure Container Apps Revision Rollback (Fastest, No Rebuild)

If a Rust deployment causes an issue in production (`pareto-backend` in resource group `rg-pareto`), route traffic back to the previous healthy Python revision:

```bash
# 1. List recent revisions to find the last healthy Python revision
az containerapp revision list \
  --name pareto-backend \
  --resource-group rg-pareto \
  --all \
  -o table

# 2. (If the revision is deactivated) Activate it first
az containerapp revision activate \
  --name pareto-backend \
  --resource-group rg-pareto \
  --revision <PYTHON_REVISION_NAME>

# 3. Route 100% of ingress traffic to that revision
az containerapp ingress traffic set \
  --name pareto-backend \
  --resource-group rg-pareto \
  --revision-weight <PYTHON_REVISION_NAME>=100
```

### Option 2: Rebuild & Deploy Python Backup via GitHub Actions

If you need to rebuild and deploy `backend/Dockerfile` from `main` without editing code:

1. Open **GitHub Actions** in the repository.
2. Select the workflow **`Trigger auto deployment for pareto-backend`** (`.github/workflows/pareto-backend-AutoDeployTrigger-118ffb89-b3f8-4249-b8e6-2444db288517.yml`).
3. Click **Run workflow**.
4. Set **`backend_runtime`** to **`python`** (default is `rust`).
5. Click **Run workflow** to build `backend/Dockerfile` and deploy it to `pareto-backend`.
