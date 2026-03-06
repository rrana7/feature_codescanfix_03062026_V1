// © 2025 KPMG LLP, a Delaware limited liability partnership and a member firm of the KPMG global organization of independent member firms affiliated with KPMG International Limited, a private English company limited by guarantee. All rights reserved.
// Confidential information, distribution is restricted and only permissible subject to KPMG Approval.

'use strict';

/**
 * Standalone script to sync all MongoDB users to PostgreSQL project_access table
 * Run from project root: node sync-users.js
 * 
 * STATUS: NOT CURRENTLY USED
 * The current implementation uses project-level RLS only.
 * User-level access control is not implemented.
 * This script is preserved for future use if user-level access is needed.
 */

const syncProjectAccess = require('./server/utilities/syncProjectAccess');

async function run() {
    console.log('Starting user sync to PostgreSQL...');
    console.log(`Target DB: ${process.env.VECTOR_DB_HOST}:${process.env.VECTOR_DB_PORT}/${process.env.VECTOR_DB_DATABASE}`);
    console.log('');
    
    const result = await syncProjectAccess.syncAllProjectAccess();
    
    if (result.success) {
        console.log('✅ Sync completed successfully!');
        console.log(`   Users synced: ${result.userCount}`);
        console.log(`   Total project accesses granted: ${result.totalAccess}`);
    } else {
        console.error('❌ Sync failed!');
        console.error(`   Error: ${result.error}`);
        process.exit(1);
    }
    
    process.exit(0);
}

run().catch(err => {
    console.error('Fatal error:', err);
    process.exit(1);
});
