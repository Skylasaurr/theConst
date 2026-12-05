Store reviewed, forward-only SQL migrations in this directory. The API applies
numbered `.sql` files in filename order and records their names and checksums in
`schema_migrations`. Applied files are not run again; add a new migration
instead of changing one that has already been deployed.

`001_create_full_schema.sql` creates a missing database (via migration admin
credentials), the complete application schema, and default lookup rows. It is
safe to run against an existing database because it uses `IF NOT EXISTS` and
`INSERT IGNORE` where applicable.

`003a_create_attendance_correction_audit.sql` creates the attendance audit
table with foreign-key types matching the baseline schema before migration 004.
Audit and refund migrations use unsigned foreign-key columns to match the
referenced baseline keys; signedness mismatches prevent these constraints on
TiDB.

`011_restore_lookup_metadata.sql` adds legacy lookup descriptions and unit
symbols so older database exports can preserve those fields during import.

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
