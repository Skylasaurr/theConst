Store reviewed, forward-only SQL migrations in this directory. The API applies
numbered `.sql` files in filename order and records their names and checksums in
`schema_migrations`. Applied files are not run again; add a new migration
instead of changing one that has already been deployed.

Before applying pending migrations, review their SQL and take an approved
database backup. The migration runner supports a preview:

```sh
npm run migrate -- --dry-run
npm run migrate
```

Run these commands from `impig-api/` with database credentials configured.
MySQL DDL is not rolled back if a migration fails, and earlier migrations stay
applied, so resolve any reported failure before retrying.

Migration `003_update_existing_install.sql` adds a unique index for product
SKU/name pairs. Check for duplicate pairs and clean them up through the approved
database process before applying it.
