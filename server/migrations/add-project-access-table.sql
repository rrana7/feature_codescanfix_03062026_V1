-- Migration: Add project_access table for RLS on data stores
-- Purpose: Enable user-level access control for data store vector tables
-- Date: 2026-02-03
-- Status: NOT CURRENTLY USED - Project-level RLS only (no user-level access control)

/*
-- Create project_access table to track which users can access which projects
CREATE TABLE IF NOT EXISTS project_access (
    id SERIAL PRIMARY KEY,
    user_id VARCHAR(255) NOT NULL,
    project_name VARCHAR(255) NOT NULL,
    project_version VARCHAR(50) NOT NULL,
    access_level VARCHAR(50) DEFAULT 'read',  -- read, write, admin
    granted_at TIMESTAMP DEFAULT CURRENT_TIMESTAMP,
    granted_by VARCHAR(255),
    
    -- Ensure unique user-project combinations
    UNIQUE(user_id, project_name, project_version)
);

-- Create indexes for efficient RLS policy checks
CREATE INDEX IF NOT EXISTS idx_project_access_user_project 
    ON project_access(user_id, project_name);

CREATE INDEX IF NOT EXISTS idx_project_access_project 
    ON project_access(project_name, project_version);

-- Add comments for documentation
COMMENT ON TABLE project_access IS 
    'Maps users to projects they can access. Used by RLS policies on data store tables.';

COMMENT ON COLUMN project_access.user_id IS 
    'MongoDB user ID from the users collection';

COMMENT ON COLUMN project_access.access_level IS 
    'Access level: read (query only), write (insert/update/delete), admin (all permissions)';
*/
