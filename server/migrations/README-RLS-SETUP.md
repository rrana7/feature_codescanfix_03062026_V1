# Data Store RLS (Row-Level Security) Setup Guide

## Overview
This implementation adds **database-enforced project-level access control** to data store vector tables using PostgreSQL Row-Level Security (RLS).

## Security Model: Project-Level RLS

### How It Works
1. **RLS policies**: Automatically filter queries based on session variables
2. **Session variables**: Set `app.current_project` and `app.current_project_version` before each query
3. **Project isolation**: Each project's data is isolated by project name and version

### Table Naming Convention
Data store tables use the format: `ds_{projectName}_{projectVersion}_{storeName}`

Example: `ds_myproject_v1_0_customer_data`

This ensures unique tables for each project version, as multiple projects can exist with the same name but different versions.

### Note: User-Level Access Control Not Implemented
This implementation provides **project-level isolation only**. All users with project context can access that project's data. User-level access control is not currently enforced.

### Benefits
- ✅ Database-enforced security (even if application is compromised)
- ✅ Project-level data isolation
- ✅ Transparent to application code
- ✅ Automatic query filtering by project context

---

## Installation Steps

### 1. Verify RLS Setup
Check that RLS is enabled on data store tables:

```sql
-- Check RLS status
SELECT schemaname, tablename, rowsecurity 
FROM pg_tables 
WHERE tablename LIKE 'ds_%';

-- Check policies
SELECT schemaname, tablename, policyname, cmd, qual
FROM pg_policies
WHERE tablename LIKE 'ds_%';

-- Check project_access data
SELECT user_id, project_name, access_level, COUNT(*) 
FROM project_access 
GROUP BY user_id, project_name, access_level;
```

---

## Usage

### Automatic Context Setting
The application automatically sets project context when accessing data stores:

```javascript
// Set security context before queries
await setSecurityContext(client, projectName, projectVersion);
```

This is handled automatically by the data store interface functions.

---

## Testing

### Test RLS Policies
```sql
-- Set session variables (simulating project context)
SET LOCAL app.current_project = 'MyProject';
SET LOCAL app.current_project_version = 'v1.0';

-- Query should only return rows for MyProject v1.0
SELECT * FROM ds_myproject_v1_0_store;

-- Try accessing different project (should return empty)
SET LOCAL app.current_project = 'OtherProject';
SELECT * FROM ds_myproject_v1_0_store;  -- Empty result due to RLS
```

### Test Application Routes
```bash
# Upload file
curl -X POST http://localhost:3000/data-stores/MyProject/v1.0/MyStore/upload \
  -F "file=@test.txt"

# Search
curl -X POST http://localhost:3000/data-stores/MyProject/v1.0/MyStore/search \
  -H "Content-Type: application/json" \
  -d '{"query": "test query", "limit": 5}'
```

---

## Performance Optimization

### Add HNSW Index for Vector Search
After creating data store tables, add vector indexes:

```sql
CREATE INDEX ON ds_myproject_store 
USING hnsw (embedding vector_cosine_ops);
```

### Connection Pooling
The implementation uses pg.Pool with these settings:
- max: 10 connections
- idleTimeoutMillis: 30000 (30s)
- connectionTimeoutMillis: 2000 (2s)

Adjust in `PostgreSQL_Interface_DataStores.js` if needed.

---

## Security Notes

### What This Protects Against
✅ Queries accessing wrong project's data  
✅ SQL injection bypassing application-level checks  
✅ Application bugs exposing wrong project data  
✅ Cross-project data leakage  

### What Is NOT Protected
The existing tables (`data_flow_embeddings`, `knowledge_base_embeddings`) are **NOT protected by RLS**. They continue to use application-level filtering only.

Only the new **data store tables (ds_*)** have RLS enabled.

### User-Level Access Control
**Not implemented.** All users with project context can access that project's data stores. User-level permissions must be enforced at the application level if needed.

---

## Troubleshooting

### Issue: "permission denied for table"
**Cause**: RLS policy blocking access  
**Fix**: Ensure project context is set correctly
```sql
SHOW app.current_project;
SHOW app.current_project_version;
```

### Issue: "unrecognized configuration parameter app.current_project"
**Cause**: Session variable not set  
**Fix**: Connection pool sets these automatically. Check that routes are using `vectorDBPool.connect()` and calling `setSecurityContext()`

### Issue: No results returned from search
**Cause**: RLS policy filtering out results or wrong project context  
**Fix**: Verify correct project context:
```javascript
console.log(`Project: ${projectName} v${projectVersion}`);
console.log(`Table: ${tableName}`);
```

**Also check**: Ensure the table name includes the correct project version (e.g., `ds_myproject_v1_0_store`)

---

## Maintenance

### Monitoring
Monitor RLS policy effectiveness:
```sql
-- Check tables with RLS enabled
SELECT tablename, rowsecurity FROM pg_tables WHERE tablename LIKE 'ds_%';

-- Check active policies
SELECT tablename, policyname FROM pg_policies WHERE tablename LIKE 'ds_%';
```

---

## References

- PostgreSQL RLS Documentation: https://www.postgresql.org/docs/current/ddl-rowsecurity.html
- pgvector Extension: https://github.com/pgvector/pgvector
- Node pg Pool: https://node-postgres.com/features/pooling
