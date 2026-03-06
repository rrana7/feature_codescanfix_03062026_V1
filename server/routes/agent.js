// © 2025 KPMG LLP, a Delaware limited liability partnership and a member firm of the KPMG global organization of independent member firms affiliated with KPMG International Limited, a private English company limited by guarantee. All rights reserved.
// Confidential information, distribution is restricted and only permissible subject to KPMG Approval.

'use strict';

const express = require('express');
const crypto = require('crypto');
const router = express.Router();

// Import agent
const agent = require('../agent/agent.js');

// Thread storage
const activeThreads = new Map();

// Run cleanup periodically
setInterval(cleanupInactiveThreads, 60 * 60 * 1000); // Every hour

/**
 * Cleanup function to remove inactive threads
 * @param {number} maxAge Maximum age in milliseconds (default: 24 hours)
 */
function cleanupInactiveThreads(maxAge = 24 * 60 * 60 * 1000) {
    const now = new Date();
    
    for (const [threadId, state] of activeThreads.entries()) {
        if (now - state.lastActive > maxAge) {
            console.log(`Cleaning up inactive thread: ${threadId}`);
            activeThreads.delete(threadId);
        }
    }
}

/**
 * Route to start a new agent conversation
 * @route GET /api/agent/conversation/start
 * @param {string} projectName - Project name from query params
 * @param {string} projectVersion - Project version from query params
 * @security RequiresAuth
 */
router.get('/agent/conversation/start', async (req, res) => {
    // Check if session exists
    if (!req.session || !req.session.id) {
        return res.status(401).json({ 
            error: 'Authentication required' 
        });
    }

    const { projectName, projectVersion } = req.query;

    // Validate required parameters
    if (!projectName || !projectVersion) {
        return res.status(400).json({ 
            error: 'Missing required parameters: projectName and projectVersion are required' 
        });
    }

    try {
        // Get session ID as user identifier
        const sessionId = req.session.id;

        // Create new thread ID
        const threadId = crypto.randomUUID();
    
        // Initialize thread state
        const threadState = {
            id: threadId,
            sessionId,
            projectName,
            projectVersion,
            createdAt: new Date(),
            lastActive: new Date()
        };
    
        // Store thread state
        activeThreads.set(threadId, threadState);

        // Return success response
        res.json({
            threadId,
            timestamp: new Date().toISOString()
        });

    } catch (error) {
        console.error('Error starting agent conversation:', error);
        res.status(500).json({ 
            error: 'Failed to start conversation',
            details: process.env.NODE_ENV === 'development' ? error.message : undefined
        });
    }
});

/**
 * Route to get thread information
 * @route GET /api/agent/conversation/:threadId
 * @param {string} threadId - Thread ID from URL params
 * @security RequiresAuth
 */
router.get('/agent/conversation/:threadId', async (req, res) => {
    // Check if session exists
    if (!req.session || !req.session.id) {
        return res.status(401).json({ 
            error: 'Authentication required' 
        });
    }

    const { threadId } = req.params;

    try {
        const threadState = activeThreads.get(threadId);

        if (!threadState) {
            return res.status(404).json({ 
                error: 'Thread not found or expired' 
            });
        }

        // Update last active time
        threadState.lastActive = new Date();

        // Return thread information (without sensitive data)
        res.json({
            threadId: threadState.id,
            projectName: threadState.projectName,
            projectVersion: threadState.projectVersion,
            createdAt: threadState.createdAt,
            lastActive: threadState.lastActive
        });

    } catch (error) {
        console.error('Error retrieving thread:', error);
        res.status(500).json({ 
            error: 'Failed to retrieve thread information',
            details: process.env.NODE_ENV === 'development' ? error.message : undefined
        });
    }
});

/**
 * Route to get chat response from agent with streaming support
 * @route POST /api/agent/conversation/:threadId/chat
 * @param {string} threadId - Thread ID from URL params
 * @param {string} message - Message in request body
 * @security RequiresAuth
 */
router.post('/agent/conversation/:threadId/chat', async (req, res) => {
    // Check if session exists
    if (!req.session || !req.session.id) {
        return res.status(401).json({ 
            error: 'Authentication required' 
        });
    }

    const { threadId } = req.params;
    const { message, dataFlowName, draftDataFlow, executionResults, fileContent, uploadedFileName, projectType, projectName, projectVersion } = req.body;

    // Validate required parameters
    if (!message) {
        return res.status(400).json({ 
            error: 'Message is required' 
        });
    }

    try {
        // Get thread state
        let threadState = activeThreads.get(threadId);
        
        // If thread not found, try to create a new one if we have project info
        if (!threadState) {
            if (!projectName || !projectVersion) {
                return res.status(404).json({ 
                    error: 'Project not defined for new thread creation, and existing thread not found' 
                });
            }

            console.log(`Thread ${threadId} not found, creating new thread for session ${req.session.id}`);
            
            // Create new thread state
            threadState = {
                id: threadId,
                sessionId: req.session.id,
                projectName,
                projectVersion,
                createdAt: new Date(),
                lastActive: new Date()
            };
            
            // Store the new thread
            activeThreads.set(threadId, threadState);
        }

        // Verify thread belongs to current session
        if (threadState.sessionId !== req.session.id) {
            return res.status(403).json({ 
                error: 'Unauthorized access to thread' 
            });
        }

        // Set up SSE headers
        res.setHeader('Content-Type', 'text/event-stream');
        res.setHeader('Cache-Control', 'no-cache, no-transform');
        res.setHeader('Connection', 'keep-alive');
        res.setHeader('X-Accel-Buffering', 'no'); // Disable nginx buffering
        res.setHeader('Content-Encoding', 'none'); // Disable compression
        
        // Disable socket timeout
        req.socket.setTimeout(0);
        
        // Send initial connection confirmation
        res.write(`:ok\n\n`);
        
        // Flush if available (compression middleware)
        if (res.flush) {
            res.flush();
        }

        // Build context from thread state and request
        const context = {
            project_name: threadState.projectName,
            project_version: threadState.projectVersion,
            ...(dataFlowName && { data_flow_name: dataFlowName }),
            ...(draftDataFlow && { draft_data_flow: draftDataFlow }),
            ...(executionResults && { execution_results: executionResults }),
            ...(projectType && { project_type: projectType })
        };

        // Event callback to stream data to client
        const eventCallback = (event) => {
            // Format as SSE event and flush immediately
            res.write(`data: ${JSON.stringify(event)}\n\n`);
            
            // Flush immediately if available
            if (res.flush) {
                res.flush();
            }
        };

        // Get response from agent with streaming
        agent.getChatResponse(
            threadId,
            message,
            context,
            fileContent,
            uploadedFileName,
            eventCallback
        ).then(() => {
            // Update thread last active time
            threadState.lastActive = new Date();
            // End the stream
            res.end();
        }).catch((error) => {
            console.error('Error in agent stream:', error);
            // Send error event
            res.write(`data: ${JSON.stringify({
                type: 'error',
                error: 'Failed to get response',
                details: process.env.NODE_ENV === 'development' ? error.message : undefined
            })}\n\n`);
            res.end();
        });

    } catch (error) {
        console.error('Error setting up stream:', error);
        res.status(500).json({ 
            error: 'Failed to set up response stream',
            details: process.env.NODE_ENV === 'development' ? error.message : undefined
        });
    }
});

/**
 * Route to end a conversation and clean up the thread
 * @route DELETE /api/agent/conversation/:threadId
 * @param {string} threadId - Thread ID from URL params
 * @security RequiresAuth
 */
router.delete('/agent/conversation/:threadId', async (req, res) => {
    // Check if session exists
    if (!req.session || !req.session.id) {
        return res.status(401).json({ 
            error: 'Authentication required' 
        });
    }

    const { threadId } = req.params;

    try {
        const threadState = activeThreads.get(threadId);

        if (!threadState) {
            return res.status(404).json({ 
                error: 'Thread not found' 
            });
        }

        // Remove thread from active threads
        activeThreads.delete(threadId);

        res.json({
            success: true,
            message: 'Conversation ended successfully',
            timestamp: new Date().toISOString()
        });

    } catch (error) {
        console.error('Error ending conversation:', error);
        res.status(500).json({ 
            error: 'Failed to end conversation',
            details: process.env.NODE_ENV === 'development' ? error.message : undefined
        });
    }
});

/**
 * Route to list all active threads for the current user
 * @route GET /api/agent/conversations
 * @security RequiresAuth
 */
router.get('/agent/conversations', async (req, res) => {
    // Check if session exists
    if (!req.session || !req.session.id) {
        return res.status(401).json({ 
            error: 'Authentication required' 
        });
    }

    try {
        const sessionId = req.session.id;
        const userThreads = [];

        // Filter threads for current session
        for (const [threadId, state] of activeThreads.entries()) {
            if (state.sessionId === sessionId) {
                userThreads.push({
                    threadId: state.id,
                    projectName: state.projectName,
                    projectVersion: state.projectVersion,
                    createdAt: state.createdAt,
                    lastActive: state.lastActive
                });
            }
        }

        res.json({
            threads: userThreads,
            count: userThreads.length
        });

    } catch (error) {
        console.error('Error listing conversations:', error);
        res.status(500).json({ 
            error: 'Failed to list conversations',
            details: process.env.NODE_ENV === 'development' ? error.message : undefined
        });
    }
});

module.exports = router;
